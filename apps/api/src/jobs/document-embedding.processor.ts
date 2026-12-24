import { QUEUES } from '@/common/constants/jobs.constants.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import { Document, DocumentStatus } from '@/database/schema/document.model.js';
import { FileStorageService } from '@/file-storage/file-storage.service.js';
import { DocumentEmbeddingService } from '@/jobs/document-embedding.service.js';
import {
  FileEmbeddingJob,
  ProcessedDocumentPayload,
} from '@/jobs/jobs.interface.js';
import { NoSuchKey } from '@aws-sdk/client-s3';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import { and, eq, inArray } from 'drizzle-orm';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';
import { WebsocketGateway } from '@/websocket/websocket.gateway.js';

@Processor(QUEUES.DOCUMENT_EMBEDDING)
export class DocumentEmbeddingProcessor extends WorkerHost {
  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    @Inject()
    private readonly fileStorageService: FileStorageService,

    @Inject()
    private readonly documentEmbeddingService: DocumentEmbeddingService,

    private readonly websocketGateway: WebsocketGateway,
  ) {
    super();
  }

  async process(
    job: FileEmbeddingJob,
  ): Promise<{ documentId: string; status: string } | void> {
    const { fileId, userId } = job.data;
    this.logger.log('info', `Received embedding job ${job.id} for ${fileId}`);

    const file = await this.claimParsedDocument(fileId, userId);
    if (!file) {
      const [current] = await this.databaseProvider.db
        .select({ status: Document.status })
        .from(Document)
        .where(
          and(eq(Document.id, fileId), eq(Document.userId, userId)),
        )
        .limit(1);

      if (current?.status === DocumentStatus.PROCESSED) {
        return { documentId: fileId, status: 'processed' };
      }

      throw new Error(
        current
          ? `Cannot embed document ${fileId} while it is ${current.status}`
          : `Document ${fileId} was not found for embedding`,
      );
    }

    this.websocketGateway.emitDocumentUpdate(userId, {
      fileId, status: 'processing', processingStage: 'chunking',
    });

    await job.updateProgress(10);

    try {
      if (!file.processedStorageKey) {
        throw new UnrecoverableError(
          `Missing processedStorageKey for document ${fileId}`,
        );
      }

      const payload = await this.downloadProcessedPayload(
        file.processedStorageKey,
      );
      await job.updateProgress(30);

      await this.documentEmbeddingService.embedDocument({
        fileId: file.id,
        userId: file.userId,
        payload,
      });
      await job.updateProgress(90);

      await this.markProcessed(file.id, file.userId);
      this.websocketGateway.emitDocumentUpdate(file.userId, {
        fileId: file.id, status: 'processed', processingStage: 'completed',
      });
      await job.updateProgress(100);
      return { documentId: file.id, status: 'processed' };
    } catch (error) {
      if (error instanceof UnrecoverableError) {
        await this.markFailed(file.id, file.userId, error.message);
        this.websocketGateway.emitDocumentUpdate(file.userId, { fileId: file.id, status: 'failed', errorMessage: error.message });
        throw error;
      }

      if (this.isPermanentEmbeddingError(error)) {
        const message =
          error instanceof Error ? error.message : 'Embedding request failed';
        await this.markFailed(file.id, file.userId, message);
        this.websocketGateway.emitDocumentUpdate(file.userId, { fileId: file.id, status: 'failed', errorMessage: message });
        throw new UnrecoverableError(message);
      }

      if (this.isMissingObjectError(error)) {
        const message = `Processed file not found in storage: ${file.processedStorageKey}`;
        await this.markFailed(file.id, file.userId, message);
        throw new UnrecoverableError(message);
      }

      const maxAttempts = Number(job.opts.attempts ?? 1);
      const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;
      if (isFinalAttempt) {
        const message = error instanceof Error ? error.message : 'Embedding failed';
        await this.markFailed(
          file.id,
          file.userId,
          message,
        );
        this.websocketGateway.emitDocumentUpdate(file.userId, { fileId: file.id, status: 'failed', errorMessage: message });
      } else {
        await this.revertToParsed(file.id, file.userId);
      }
      this.logger.error(
        `Transient error embedding document ${fileId} for job ${job.id}`,
        error,
      );
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: FileEmbeddingJob | undefined, error: Error) {
    if (!job || job.attemptsMade < Number(job.opts.attempts ?? 1)) {
      return;
    }

    await this.databaseProvider.db
      .update(Document)
      .set({
        status: DocumentStatus.FAILED,
        errorMessage: error.message,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(Document.id, job.data.fileId),
          eq(Document.userId, job.data.userId),
          inArray(Document.status, [
            DocumentStatus.PARSED,
            DocumentStatus.PROCESSING,
          ]),
        ),
      );
    this.websocketGateway.emitDocumentUpdate(job.data.userId, {
      fileId: job.data.fileId, status: 'failed', errorMessage: error.message,
    });
  }

  private async claimParsedDocument(fileId: string, userId: string) {
    return this.databaseProvider.db.transaction(async (tx) => {
      const [file] = await tx
        .select()
        .from(Document)
        .where(
          and(
            eq(Document.id, fileId),
            eq(Document.userId, userId),
            inArray(Document.status, [DocumentStatus.PARSED, DocumentStatus.PROCESSING]),
          ),
        )
        .for('update')
        .limit(1);

      if (!file) {
        this.logger.warn(
          `Skipping embedding for ${fileId}: document not in PARSED state or does not belong to user ${userId}`,
        );
        return null;
      }

      const [claimedFile] = await tx
        .update(Document)
        .set({
          status: DocumentStatus.PROCESSING,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(Document.id, file.id),
            eq(Document.userId, file.userId),
            inArray(Document.status, [DocumentStatus.PARSED, DocumentStatus.PROCESSING]),
          ),
        )
        .returning();

      return claimedFile ?? null;
    });
  }

  private async downloadProcessedPayload(
    storageKey: string,
  ): Promise<ProcessedDocumentPayload> {
    const objectBody = await this.fileStorageService.getFile(storageKey);
    if (!objectBody) {
      throw new UnrecoverableError(
        `Processed file not found in storage: ${storageKey}`,
      );
    }

    const raw = await objectBody.transformToString('utf-8');
    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new UnrecoverableError(
        `Invalid JSON in processed file: ${storageKey}`,
      );
    }

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof (parsed as ProcessedDocumentPayload).markdown !== 'string' ||
      (parsed as ProcessedDocumentPayload).markdown.trim().length === 0
    ) {
      throw new UnrecoverableError(
        `Processed file ${storageKey} is missing valid markdown content`,
      );
    }

    return parsed as ProcessedDocumentPayload;
  }

  private async markProcessed(fileId: string, userId: string): Promise<void> {
    await this.databaseProvider.db
      .update(Document)
      .set({
        status: DocumentStatus.PROCESSED,
        processedAt: new Date(),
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

  private async revertToParsed(fileId: string, userId: string): Promise<void> {
    await this.databaseProvider.db
      .update(Document)
      .set({
        status: DocumentStatus.PARSED,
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

  private isMissingObjectError(error: unknown): boolean {
    if (error instanceof NoSuchKey) {
      return true;
    }

    if (error && typeof error === 'object') {
      const err = error as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };
      return (
        err.name === 'NoSuchKey' ||
        err.name === 'NotFound' ||
        err.$metadata?.httpStatusCode === 404
      );
    }

    return false;
  }

  private isPermanentEmbeddingError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }

    const statusCode = (error as { status_code?: unknown }).status_code;
    return (
      typeof statusCode === 'number' &&
      statusCode >= 400 &&
      statusCode < 500 &&
      statusCode !== 408 &&
      statusCode !== 429
    );
  }
}
