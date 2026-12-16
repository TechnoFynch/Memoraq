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
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
} from 'drizzle-orm';
import { DocumentProgress } from '@/database/schema/document-progress.model.js';
import { DocumentProject } from '@/database/schema/document-project.model.js';

interface ListDocumentsQuery {
  search?: string;
  status?: string;
  fileType?: string;
  sortBy?: string;
  sortDir?: string;
  page?: string | number;
  pageSize?: string | number;
}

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

  async listDocuments(user: LoggedInUser, query: ListDocumentsQuery = {}) {
    try {
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(200, Math.max(1, Number(query.pageSize) || 8));
      const conditions = [eq(Document.userId, user.id)];

      const search = query.search?.trim();
      if (search) {
        conditions.push(ilike(Document.name, `%${search}%`));
      }

      if (
        query.status &&
        query.status !== 'all' &&
        Object.values(DocumentStatus).includes(query.status as DocumentStatus)
      ) {
        conditions.push(eq(Document.status, query.status as DocumentStatus));
      }

      const fileType = query.fileType?.trim().toUpperCase();
      if (fileType && fileType !== 'ALL' && /^[A-Z0-9]+$/.test(fileType)) {
        const extensionMatch = (extension: string) =>
          ilike(Document.name, `%.${extension}`);

        switch (fileType) {
          case 'PDF':
            conditions.push(
              or(eq(Document.mimeType, 'application/pdf'), extensionMatch('pdf'))!,
            );
            break;
          case 'DOCX':
            conditions.push(
              or(
                eq(
                  Document.mimeType,
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                ),
                extensionMatch('docx'),
                extensionMatch('doc'),
              )!,
            );
            break;
          case 'PPTX':
            conditions.push(
              or(
                eq(
                  Document.mimeType,
                  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                ),
                extensionMatch('pptx'),
              )!,
            );
            break;
          case 'XLSX':
            conditions.push(
              or(
                eq(
                  Document.mimeType,
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                ),
                extensionMatch('xlsx'),
              )!,
            );
            break;
          case 'CSV':
            conditions.push(extensionMatch('csv'));
            break;
          case 'MD':
            conditions.push(
              or(eq(Document.mimeType, 'text/markdown'), extensionMatch('md'))!,
            );
            break;
          case 'HTML':
            conditions.push(
              or(eq(Document.mimeType, 'text/html'), extensionMatch('html'))!,
            );
            break;
          default:
            conditions.push(extensionMatch(fileType.toLowerCase()));
        }
      }

      const where = and(...conditions);
      const [{ total = 0 } = {}] = await this.databaseProvider.db
        .select({ total: count() })
        .from(Document)
        .where(where);

      const sortBy =
        query.sortBy === 'name' || query.sortBy === 'size'
          ? query.sortBy
          : 'createdAt';
      const sortColumn =
        sortBy === 'name'
          ? Document.name
          : sortBy === 'size'
            ? Document.size
            : Document.createdAt;
      const primaryOrder =
        query.sortDir === 'asc' ? asc(sortColumn) : desc(sortColumn);

      const documents = await this.databaseProvider.db
        .select()
        .from(Document)
        .where(where)
        .orderBy(primaryOrder, desc(Document.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      const documentIds = documents.map((document) => document.id);
      const [progressRows, projectRows] = documentIds.length
        ? await Promise.all([
            this.databaseProvider.db
              .select()
              .from(DocumentProgress)
              .where(inArray(DocumentProgress.documentId, documentIds)),
            this.databaseProvider.db
              .select()
              .from(DocumentProject)
              .where(inArray(DocumentProject.documentId, documentIds)),
          ])
        : [[], []];

      const progressByDocument = new Map(
        progressRows.map((progress) => [progress.documentId, progress] as const),
      );
      const projectsByDocument = new Map<string, string[]>();
      for (const relation of projectRows) {
        const projectIds = projectsByDocument.get(relation.documentId) ?? [];
        projectIds.push(relation.projectId);
        projectsByDocument.set(relation.documentId, projectIds);
      }

      const items = documents.map((document) => {
        const progress = progressByDocument.get(document.id);
        return {
          ...document,
          progress: {
            processingStage: progress?.processingStage ?? 'pending',
            totalChunks: progress?.totalChunks ?? 0,
            processedChunks: progress?.processedChunks ?? 0,
            updatedAt: progress?.updatedAt ?? document.updatedAt,
          },
          projectIds: projectsByDocument.get(document.id) ?? [],
        };
      });

      return TResponse(HttpStatusCodes.OK, true, 'Documents retrieved', {
        items,
        total: Number(total),
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(Number(total) / pageSize)),
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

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
    const documents = uploadedFiles.map((file, index) => {
      const queueResult = queueResults[index];
      const queued = queueResult?.status === 'fulfilled';
      return {
        ...file,
        status: queued ? DocumentStatus.QUEUED : DocumentStatus.UPLOADED,
        errorMessage: queued
          ? null
          : queueResult?.status === 'rejected'
            ? queueResult.reason instanceof Error
              ? queueResult.reason.message
              : 'Failed to queue document for processing'
            : null,
        progress: {
          processingStage: 'pending',
          totalChunks: 0,
          processedChunks: 0,
          updatedAt: file.updatedAt,
        },
        projectIds: [],
      };
    });

    return TResponse(
      HttpStatusCodes.OK,
      true,
      `${successFiles.length} files uploaded successfully`,
      { files: successFiles, documents },
    );
  }
}
