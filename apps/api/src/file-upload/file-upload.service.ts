import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';
import { TResponse } from '@/common/utils/response.util.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import { FileStorageService } from '@/file-storage/file-storage.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';
import { randomUUID, createHash } from 'node:crypto';
import { Document, DocumentStatus } from '@/database/schema/document.model.js';
import { LoggedInUser } from '@/users/users.validator.js';
import { UsersService } from '@/users/users.service.js';
import { InjectQueue } from '@nestjs/bullmq';
import { QUEUES } from '@/common/constants/jobs.constants.js';
import { Queue } from 'bullmq';
import { and, eq, inArray } from 'drizzle-orm';

@Injectable()
export class FileUploadService {
  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly storageService: FileStorageService,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    @Inject()
    private readonly userService: UsersService,

    @InjectQueue(QUEUES.DOCUMENT_PROCESSING)
    private readonly documentQueue: Queue,
  ) {}

  async uploadFile(files: Express.Multer.File[], user: LoggedInUser) {
    if (!files?.length) {
      return TResponse(HttpStatusCodes.BAD_REQUEST, false, 'No files provided');
    }

    const existingUser = await this.userService.findByEmail(user.email);

    if (!existingUser) {
      return TResponse(
        HttpStatusCodes.UNAUTHORIZED,
        false,
        "You're not authorized to do this",
      );
    }

    const filesWithHash = files.map((file) => ({
      file,
      contentHash: createHash('sha256').update(file.buffer).digest('hex'),
    }));

    const hashes = filesWithHash.map((item) => item.contentHash);

    if (new Set(hashes).size !== hashes.length) {
      return TResponse(
        HttpStatusCodes.CONFLICT,
        false,
        'Duplicate files found in the upload batch',
      );
    }

    const existingDocuments = await this.databaseProvider.db
      .select({
        id: Document.id,
        name: Document.name,
        contentHash: Document.contentHash,
      })
      .from(Document)
      .where(
        and(
          eq(Document.userId, existingUser.id),
          inArray(Document.contentHash, hashes),
        ),
      );

    if (existingDocuments.length > 0) {
      return TResponse(
        HttpStatusCodes.CONFLICT,
        false,
        'This document already exists on the server',
        {
          existingFiles: existingDocuments.map((doc) => doc.name),
        },
      );
    }

    const uploadedKeys: string[] = [];
    let uploadedFiles: (typeof Document.$inferSelect)[];

    try {
      const uploadResults = await Promise.allSettled(
        filesWithHash.map(async ({ file, contentHash }) => {
          const fileKey = `users/${existingUser.id}/documents/${randomUUID()}`;
          const storageKey = await this.storageService.uploadFile(
            fileKey,
            file.buffer,
            file.mimetype,
          );
          uploadedKeys.push(storageKey);

          return {
            name: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            storageKey,
            userId: existingUser.id,
            status: DocumentStatus.UPLOADED,
            contentHash,
          };
        }),
      );

      const recordsToInsert: (typeof Document.$inferInsert)[] = [];

      uploadResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          recordsToInsert.push(result.value);
        } else {
          this.logger.error(
            `Failed to upload ${filesWithHash[index].file.originalname}: ${result.reason}`,
          );
        }
      });

      if (recordsToInsert.length === 0) {
        throw new Error('All file uploads failed');
      }

      uploadedFiles = await this.databaseProvider.db
        .insert(Document)
        .values(recordsToInsert)
        .returning();
    } catch (error) {
      if (uploadedKeys.length > 0) {
        await Promise.allSettled(
          uploadedKeys.map((key) => this.storageService.deleteFile(key)),
        );
      }

      const pgError =
        error && typeof error === 'object' && 'cause' in error
          ? (error as { cause?: { code?: string } }).cause
          : (error as { code?: string } | null);

      if (pgError?.code === '23505') {
        return TResponse(
          HttpStatusCodes.CONFLICT,
          false,
          'This document already exists on the server',
        );
      }

      this.logger.error(error);
      throw error;
    }

    const queueResults = await Promise.allSettled(
      uploadedFiles.map((uf) =>
        this.documentQueue.add(
          'process-document',
          {
            fileId: uf.id,
            userId: existingUser.id,
          },
          {
            jobId: `${existingUser.id}#${uf.id}`,
          },
        ),
      ),
    );

    const queuedIds: string[] = [];
    const failedUpdates: Promise<unknown>[] = [];

    queueResults.forEach((result, index) => {
      const doc = uploadedFiles[index];
      if (result.status === 'fulfilled') {
        queuedIds.push(doc.id);
      } else {
        const errorMessage =
          result.reason instanceof Error
            ? result.reason.message
            : 'Failed to queue document for processing';
        this.logger.error(
          `Failed to queue document ${doc.id}: ${errorMessage}`,
        );
        failedUpdates.push(
          this.databaseProvider.db
            .update(Document)
            .set({
              status: DocumentStatus.UPLOADED,
              errorMessage,
              updatedAt: new Date(),
            })
            .where(eq(Document.id, doc.id)),
        );
      }
    });

    await Promise.allSettled([
      queuedIds.length > 0
        ? this.databaseProvider.db
            .update(Document)
            .set({
              status: DocumentStatus.QUEUED,
              updatedAt: new Date(),
            })
            .where(
              and(
                inArray(Document.id, queuedIds),
                eq(Document.status, DocumentStatus.UPLOADED),
              ),
            )
        : Promise.resolve(),
      ...failedUpdates,
    ]);

    const successFiles = uploadedFiles.map((file) => file.name);

    return TResponse(
      HttpStatusCodes.OK,
      true,
      `${successFiles.length} files uploaded successfully`,
      { files: successFiles },
    );
  }
}
