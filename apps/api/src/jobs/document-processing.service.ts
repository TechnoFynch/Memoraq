import { QUEUES } from '@/common/constants/jobs.constants.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import { Document, DocumentStatus } from '@/database/schema/document.model.js';
import {
  DocumentProcessingStage,
  DocumentProgress,
} from '@/database/schema/document-progress.model.js';
import { FileStorageService } from '@/file-storage/file-storage.service.js';
import {
  DoclingAsyncSubmitResponse,
  DoclingResultResponse,
  DoclingStatusResponse,
  NormalizedDoclingResult,
  ProcessDocumentInput,
} from '@/jobs/jobs.interface.js';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  HttpClient,
  HttpNetworkError,
  HttpResponseError,
  HttpTimeoutError,
} from '@nestjs/http-client';
import { Queue, UnrecoverableError } from 'bullmq';
import { and, eq } from 'drizzle-orm';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { setTimeout as delay } from 'node:timers/promises';
import { Logger } from 'winston';
import { extname } from 'node:path';
import { WebsocketGateway } from '@/websocket/websocket.gateway.js';

const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_POLL_TIMEOUT_MS = 300_000;

@Injectable()
export class DocumentProcessingService {
  private readonly pollIntervalMs: number;
  private readonly pollTimeoutMs: number;

  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly httpClient: HttpClient,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    @Inject()
    private readonly fileStorageService: FileStorageService,

    @InjectQueue(QUEUES.DOCUMENT_EMBEDDING)
    private readonly embeddingQueue: Queue,

    private readonly websocketGateway: WebsocketGateway,

    config: ConfigService,
  ) {
    this.pollIntervalMs =
      config.get<number>('app.docling.pollIntervalMs') ??
      DEFAULT_POLL_INTERVAL_MS;
    this.pollTimeoutMs =
      config.get<number>('app.docling.pollTimeoutMs') ??
      DEFAULT_POLL_TIMEOUT_MS;
  }

  /**
   * Submits a document to Docling, polls until completion, validates and stores
   * the normalized output in S3, updates PostgreSQL, and enqueues embedding.
   */
  async processDocument(
    input: ProcessDocumentInput,
  ): Promise<NormalizedDoclingResult> {
    const { fileId, userId } = input;

    try {
      await this.upsertParsingProgress(fileId);
      this.websocketGateway.emitDocumentUpdate(userId, { fileId, status: 'processing', processingStage: 'parsing' });
      await input.onProgress?.(12);

      if (extname(input.filename).toLowerCase() === '.json') {
        const parsed: unknown = JSON.parse(input.buffer.toString('utf-8'));
        const markdown = `# ${input.filename}\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``;
        const json = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? parsed as Record<string, unknown>
          : { data: parsed };
        const taskId = `native-json-${fileId}`;
        const processedAt = new Date();
        const storageKey = this.buildProcessedStorageKey(userId, fileId);
        await this.storeNormalizedResult(storageKey, {
          taskId, fileId, userId, markdown, json, processedAt: processedAt.toISOString(),
        });
        await this.enqueueEmbeddingJob(fileId, userId);
        await this.markParsed(fileId, userId, storageKey);
        this.websocketGateway.emitDocumentUpdate(userId, { fileId, status: 'parsed', processingStage: 'chunking' });
        return { taskId, fileId, userId, markdown, json, storageKey, processedAt };
      }

      let taskId = input.existingTaskId ?? null;

      if (!taskId) {
        taskId = await this.submitDoclingTask(input);
        await this.persistTaskId(fileId, userId, taskId);
        await input.onProgress?.(18);
      } else {
        this.logger.log(
          'info',
          `Resuming existing Docling task ${taskId} for file ${fileId}`,
        );
      }

      await this.pollDoclingTask(taskId, input.onProgress);

      const { markdown, json } = await this.fetchAndValidateResult(taskId);
      await input.onProgress?.(76);
      const processedAt = new Date();
      const storageKey = this.buildProcessedStorageKey(userId, fileId);

      await this.storeNormalizedResult(storageKey, {
        taskId,
        fileId,
        userId,
        markdown,
        json,
        processedAt: processedAt.toISOString(),
      });
      await input.onProgress?.(87);

      await this.enqueueEmbeddingJob(fileId, userId);
      await this.markParsed(fileId, userId, storageKey);
      this.websocketGateway.emitDocumentUpdate(userId, { fileId, status: 'parsed', processingStage: 'chunking' });
      await input.onProgress?.(98);

      return {
        taskId,
        fileId,
        userId,
        markdown,
        json,
        storageKey,
        processedAt,
      };
    } catch (error) {
      if (error instanceof UnrecoverableError) {
        await this.markFailed(fileId, userId, error.message);
        this.websocketGateway.emitDocumentUpdate(userId, { fileId, status: 'failed', errorMessage: error.message });
        throw error;
      }

      if (this.isPermanentError(error)) {
        const message =
          error instanceof Error ? error.message : 'Document conversion failed';
        await this.markFailed(fileId, userId, message);
        this.websocketGateway.emitDocumentUpdate(userId, { fileId, status: 'failed', errorMessage: message });
        throw new UnrecoverableError(message);
      }

      // Transient error: revert to QUEUED so BullMQ retries can re-claim the row
      await this.revertToQueued(fileId, userId);
      this.logger.error(
        `Transient error processing document ${fileId} for user ${userId}`,
        error,
      );
      throw error;
    }
  }

  private async submitDoclingTask(
    input: ProcessDocumentInput,
  ): Promise<string> {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(input.buffer)], {
      type: input.mimeType || 'application/octet-stream',
    });

    formData.append('files', blob, input.filename);
    formData.append('to_formats', 'md');
    formData.append('to_formats', 'json');
    formData.append('image_export_mode', 'placeholder');
    formData.append('do_ocr', 'true');

    const response = await this.httpClient.post<DoclingAsyncSubmitResponse>(
      '/convert/file/async',
      { body: formData },
    );

    const taskId = response.data?.task_id;
    if (!taskId || typeof taskId !== 'string') {
      throw new UnrecoverableError(
        'Docling did not return a valid task_id on submission',
      );
    }

    return taskId;
  }

  private async pollDoclingTask(
    taskId: string,
    onProgress?: (percentage: number) => Promise<void>,
  ): Promise<void> {
    const deadline = Date.now() + this.pollTimeoutMs;
    const startedAt = Date.now();
    let lastProgress = 18;

    while (Date.now() < deadline) {
      const response = await this.httpClient.get<DoclingStatusResponse>(
        `/status/poll/${encodeURIComponent(taskId)}`,
      );

      const status = response.data?.task_status?.toLowerCase();

      if (status === 'success' || status === 'completed') {
        await onProgress?.(72);
        return;
      }

      if (status === 'failure' || status === 'revoked' || status === 'error') {
        const reason =
          response.data?.error_message ||
          `Docling task ${taskId} ended with status "${status}"`;
        throw new UnrecoverableError(reason);
      }

      const estimatedProgress = Math.min(
        70,
        18 + Math.floor(((Date.now() - startedAt) / this.pollTimeoutMs) * 52),
      );
      if (estimatedProgress > lastProgress) {
        lastProgress = estimatedProgress;
        await onProgress?.(estimatedProgress);
      }

      await delay(this.pollIntervalMs);
    }

    throw new Error(
      `Docling task ${taskId} timed out after ${this.pollTimeoutMs}ms`,
    );
  }

  private async fetchAndValidateResult(taskId: string): Promise<{
    markdown: string;
    json: Record<string, unknown> | null;
  }> {
    const response = await this.httpClient.get<DoclingResultResponse>(
      `/result/${encodeURIComponent(taskId)}`,
    );

    const doc = response.data?.document;
    const rawMarkdown = doc?.md_content;

    if (typeof rawMarkdown !== 'string' || rawMarkdown.trim().length === 0) {
      throw new UnrecoverableError(
        `Docling task ${taskId} returned missing or empty Markdown output`,
      );
    }

    const rawJson = doc?.json_content;
    let json: Record<string, unknown> | null = null;

    if (rawJson !== undefined && rawJson !== null) {
      if (typeof rawJson !== 'object' || Array.isArray(rawJson)) {
        throw new UnrecoverableError(
          `Docling task ${taskId} returned invalid JSON document structure`,
        );
      }
      json = rawJson as Record<string, unknown>;
    }

    return { markdown: rawMarkdown, json };
  }

  private buildProcessedStorageKey(userId: string, fileId: string): string {
    return `users/${userId}/documents/${fileId}/processed.json`;
  }

  private async storeNormalizedResult(
    storageKey: string,
    payload: {
      taskId: string;
      fileId: string;
      userId: string;
      markdown: string;
      json: Record<string, unknown> | null;
      processedAt: string;
    },
  ): Promise<void> {
    const buffer = Buffer.from(JSON.stringify(payload), 'utf-8');
    await this.fileStorageService.uploadFile(
      storageKey,
      buffer,
      'application/json',
    );
  }

  private async enqueueEmbeddingJob(
    fileId: string,
    userId: string,
  ): Promise<void> {
    await this.embeddingQueue.add(
      'embed-document',
      { fileId, userId },
      { jobId: `${userId}#${fileId}` },
    );
  }

  private async upsertParsingProgress(documentId: string): Promise<void> {
    await this.databaseProvider.db
      .insert(DocumentProgress)
      .values({
        documentId,
        processingStage: DocumentProcessingStage.PARSING,
        totalChunks: 0,
        processedChunks: 0,
      })
      .onConflictDoUpdate({
        target: DocumentProgress.documentId,
        set: {
          processingStage: DocumentProcessingStage.PARSING,
          totalChunks: 0,
          processedChunks: 0,
          updatedAt: new Date(),
        },
      });
  }

  private async persistTaskId(
    fileId: string,
    userId: string,
    doclingTaskId: string,
  ): Promise<void> {
    await this.databaseProvider.db
      .update(Document)
      .set({
        doclingTaskId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(Document.id, fileId),
          eq(Document.userId, userId),
          eq(Document.status, DocumentStatus.PROCESSING),
        ),
      );
  }

  private async markParsed(
    fileId: string,
    userId: string,
    processedStorageKey: string,
  ): Promise<void> {
    await this.databaseProvider.db
      .update(Document)
      .set({
        status: DocumentStatus.PARSED,
        processedStorageKey,
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(Document.id, fileId),
          eq(Document.userId, userId),
          eq(Document.status, DocumentStatus.PROCESSING),
        ),
      );
  }

  private async markFailed(
    fileId: string,
    userId: string,
    errorMessage: string,
  ): Promise<void> {
    await this.databaseProvider.db
      .update(Document)
      .set({
        status: DocumentStatus.FAILED,
        errorMessage,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(Document.id, fileId),
          eq(Document.userId, userId),
          eq(Document.status, DocumentStatus.PROCESSING),
        ),
      );
  }

  private async revertToQueued(fileId: string, userId: string): Promise<void> {
    await this.databaseProvider.db
      .update(Document)
      .set({
        status: DocumentStatus.QUEUED,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(Document.id, fileId),
          eq(Document.userId, userId),
          eq(Document.status, DocumentStatus.PROCESSING),
        ),
      );
  }

  private isPermanentError(error: unknown): boolean {
    if (error instanceof HttpNetworkError || error instanceof HttpTimeoutError) {
      return false;
    }

    if (error instanceof HttpResponseError) {
      // 4xx (except 408 Request Timeout and 429 Too Many Requests) are permanent
      return (
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408 &&
        error.status !== 429
      );
    }

    return false;
  }
}
