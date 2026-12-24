import { QUEUES } from '@/common/constants/jobs.constants.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import { Document, DocumentStatus } from '@/database/schema/document.model.js';
import { FileStorageService } from '@/file-storage/file-storage.service.js';
import { FileProcessingJob } from '@/jobs/jobs.interface.js';
import { DocumentProcessingService } from '@/jobs/document-processing.service.js';
import { NoSuchKey } from '@aws-sdk/client-s3';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import { and, eq, inArray } from 'drizzle-orm';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';
import { WebsocketGateway } from '@/websocket/websocket.gateway.js';

@Processor(QUEUES.DOCUMENT_PROCESSING)
export class DocumentProcessor extends WorkerHost {
  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    @Inject()
    private readonly fileStorageService: FileStorageService,

    @Inject()
    private readonly documentProcessingService: DocumentProcessingService,

    private readonly websocketGateway: WebsocketGateway,
  ) {
    super();
  }

  async process(job: FileProcessingJob): Promise<any> {
    this.logger.log('info', `Received Job: ${job.id}`);

    const file = await this.databaseProvider.db.transaction(async (tx) => {
      const [file] = await tx
        .select()
        .from(Document)
        .where(
          and(
            eq(Document.id, job.data.fileId),
            eq(Document.userId, job.data.userId),
            eq(Document.status, DocumentStatus.QUEUED),
          ),
        )
        .for('update')
        .limit(1);

      if (!file) {
        this.logger.warn(
          `Invalid File: ${job.data.fileId}. File is already processed or does not belong to the user ${job.data.userId}`,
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
            eq(Document.status, DocumentStatus.QUEUED),
          ),
        )
        .returning();

      return claimedFile ?? null;
    });

    if (!file) {
      const [current] = await this.databaseProvider.db
        .select({ status: Document.status })
        .from(Document)
        .where(
          and(
            eq(Document.id, job.data.fileId),
            eq(Document.userId, job.data.userId),
          ),
        )
        .limit(1);

      if (current?.status === DocumentStatus.PROCESSED) {
        return { documentId: job.data.fileId, status: 'processed' };
      }

      throw new Error(
        current
          ? `Cannot process document ${job.data.fileId} while it is ${current.status}`
          : `Document ${job.data.fileId} was not found for processing`,
      );
    }

    this.websocketGateway.emitDocumentUpdate(file.userId, {
      fileId: file.id, status: 'processing', processingStage: 'parsing',
    });

    await job.updateProgress(5);

    let documentBuffer: Buffer;

    try {
      const document = await this.fileStorageService.getFile(file.storageKey);

      if (!document) {
        await this.markFailedIfProcessing(
          file.id,
          file.userId,
          'File not found in storage',
        );
        throw new UnrecoverableError(
          `File not found in storage: ${file.storageKey}`,
        );
      }

      const byteArray = await document.transformToByteArray();
      documentBuffer = Buffer.from(
        byteArray.buffer,
        byteArray.byteOffset,
        byteArray.byteLength,
      );
      await job.updateProgress(10);
    } catch (error) {
      if (error instanceof UnrecoverableError) {
        throw error;
      }

      if (this.isMissingObjectError(error)) {
        await this.markFailedIfProcessing(
          file.id,
          file.userId,
          'File not found in storage',
        );
        throw new UnrecoverableError(
          `File not found in storage: ${file.storageKey}`,
        );
      }

      // Temporary S3/network error: revert to QUEUED so BullMQ retries can claim it
      await this.databaseProvider.db
        .update(Document)
        .set({
          status: DocumentStatus.QUEUED,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(Document.id, file.id),
            eq(Document.userId, file.userId),
            eq(Document.status, DocumentStatus.PROCESSING),
          ),
        );

      this.logger.error(
        `Temporary error retrieving file ${file.storageKey} for job ${job.id}`,
        error,
      );
      throw error;
    }

    await this.documentProcessingService.processDocument({
      fileId: file.id,
      userId: file.userId,
      buffer: documentBuffer,
      filename: file.name,
      mimeType: file.mimeType,
      existingTaskId: file.doclingTaskId,
      onProgress: (progress) => job.updateProgress(progress),
    });

    await job.updateProgress(100);
    return { documentId: file.id, status: 'parsed' };
  }

  @OnWorkerEvent('failed')
  async onFailed(job: FileProcessingJob | undefined, error: Error) {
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
            DocumentStatus.QUEUED,
            DocumentStatus.PROCESSING,
          ]),
        ),
      );
    this.websocketGateway.emitDocumentUpdate(job.data.userId, {
      fileId: job.data.fileId, status: 'failed', errorMessage: error.message,
    });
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

  private async markFailedIfProcessing(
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
    this.websocketGateway.emitDocumentUpdate(userId, {
      fileId, status: 'failed', errorMessage,
    });
  }
}
