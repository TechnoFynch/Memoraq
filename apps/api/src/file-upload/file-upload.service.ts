import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';
import { TResponse } from '@/common/utils/response.util.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import { FileStorageService } from '@/file-storage/file-storage.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';
import { WebsocketGateway } from '@/websocket/websocket.gateway.js';
import { randomUUID, createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { Document, DocumentStatus } from '@/database/schema/document.model.js';
import { DocumentChunk } from '@/database/schema/document-chunk.model.js';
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
  sql,
} from 'drizzle-orm';
import {
  DocumentProcessingStage,
  DocumentProgress,
} from '@/database/schema/document-progress.model.js';
import { DocumentProject } from '@/database/schema/document-project.model.js';
import { extname } from 'node:path';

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

    @InjectQueue(QUEUES.DOCUMENT_EMBEDDING)
    private readonly embeddingQueue: Queue,

    private readonly websocketGateway: WebsocketGateway,
  ) {}

  async getDocumentById(id: string, user: LoggedInUser) {
    try {
      let [document] = await this.databaseProvider.db
        .select()
        .from(Document)
        .where(and(eq(Document.id, id), eq(Document.userId, user.id)))
        .limit(1);

      if (!document) {
        return TResponse(
          HttpStatusCodes.NOT_FOUND,
          false,
          'Document not found',
        );
      }

      if (
        [DocumentStatus.PROCESSING, DocumentStatus.PARSED].some(
          (status) => status === document.status,
        ) &&
        !(await this.hasLiveJob(id, user.id))
      ) {
        const errorMessage =
          (await this.getLatestJobError(id, user.id)) ??
          'Background processing ended before the document finished. Retry it or delete it.';
        await this.databaseProvider.db
          .update(Document)
          .set({
            status: DocumentStatus.FAILED,
            errorMessage,
            updatedAt: new Date(),
          })
          .where(and(eq(Document.id, id), eq(Document.userId, user.id)));
        document = {
          ...document,
          status: DocumentStatus.FAILED,
          errorMessage,
        };
      }

      const [progressRows, projectRows, tokenRows] = await Promise.all([
        this.databaseProvider.db
          .select()
          .from(DocumentProgress)
          .where(eq(DocumentProgress.documentId, id))
          .limit(1),
        this.databaseProvider.db
          .select({ projectId: DocumentProject.projectId })
          .from(DocumentProject)
          .where(eq(DocumentProject.documentId, id)),
        this.databaseProvider.db
          .select({
            total: sql<number>`coalesce(sum(${DocumentChunk.tokenCount}), 0)`,
          })
          .from(DocumentChunk)
          .where(eq(DocumentChunk.documentId, id)),
      ]);

      let markdownPreview: string | undefined;
      let markdownPreviewTruncated = false;
      if (document.processedStorageKey) {
        try {
          const body = await this.storageService.getFile(
            document.processedStorageKey,
          );
          if (body) {
            const payload: unknown = JSON.parse(
              await body.transformToString('utf-8'),
            );
            if (
              payload &&
              typeof payload === 'object' &&
              'markdown' in payload &&
              typeof payload.markdown === 'string'
            ) {
              const safePreview = payload.markdown.replace(
                /!\[([^\]]*)\]\(data:image\/[^;]+;base64,[^)]+\)/g,
                (_match, alt: string) => `[Image${alt ? `: ${alt}` : ' from original file'}]`,
              );
              markdownPreviewTruncated = safePreview.length > 20_000;
              markdownPreview = safePreview.slice(0, 20_000);
            }
          }
        } catch (error) {
          this.logger.warn(
            `Unable to load processed preview for document ${id}`,
            error,
          );
        }
      }

      const progress = progressRows[0];
      return TResponse(HttpStatusCodes.OK, true, 'Document retrieved', {
        ...document,
        progress: {
          processingStage: progress?.processingStage ?? 'pending',
          totalChunks: progress?.totalChunks ?? 0,
          processedChunks: progress?.processedChunks ?? 0,
          updatedAt: progress?.updatedAt ?? document.updatedAt,
        },
        projectIds: projectRows.map((project) => project.projectId),
        tokenCount: Number(tokenRows[0]?.total ?? 0),
        markdownPreview,
        markdownPreviewTruncated,
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async downloadDocument(id: string, user: LoggedInUser) {
    const [document] = await this.databaseProvider.db.select().from(Document)
      .where(and(eq(Document.id, id), eq(Document.userId, user.id))).limit(1);
    if (!document) return null;
    const body = await this.storageService.getFile(document.storageKey);
    if (!body) return null;
    return { name: document.name, mimeType: document.mimeType, buffer: Buffer.from(await body.transformToByteArray()) };
  }

  async retryDocument(id: string, user: LoggedInUser) {
    try {
      const [document] = await this.databaseProvider.db
        .select()
        .from(Document)
        .where(and(eq(Document.id, id), eq(Document.userId, user.id)))
        .limit(1);

      if (!document) {
        return TResponse(
          HttpStatusCodes.NOT_FOUND,
          false,
          'Document not found',
        );
      }

      if (document.status !== DocumentStatus.FAILED) {
        return TResponse(
          HttpStatusCodes.CONFLICT,
          false,
          `A document in ${document.status} state cannot be retried`,
        );
      }

      if (await this.hasLiveJob(id, user.id)) {
        return TResponse(
          HttpStatusCodes.CONFLICT,
          false,
          'This document already has a queued or active job',
        );
      }

      const retryEmbedding = Boolean(document.processedStorageKey);
      const nextStatus = retryEmbedding
        ? DocumentStatus.PARSED
        : DocumentStatus.QUEUED;
      const now = new Date();

      await this.databaseProvider.db
        .update(Document)
        .set({
          status: nextStatus,
          errorMessage: null,
          doclingTaskId: retryEmbedding ? document.doclingTaskId : null,
          updatedAt: now,
        })
        .where(and(eq(Document.id, id), eq(Document.userId, user.id)));

      await this.databaseProvider.db
        .insert(DocumentProgress)
        .values({
          documentId: id,
          processingStage: DocumentProcessingStage.PENDING,
          totalChunks: 0,
          processedChunks: 0,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: DocumentProgress.documentId,
          set: {
            processingStage: DocumentProcessingStage.PENDING,
            totalChunks: 0,
            processedChunks: 0,
            updatedAt: now,
          },
        });

      try {
        if (retryEmbedding) {
          await this.embeddingQueue.add(
            'embed-document',
            { fileId: id, userId: user.id },
            { jobId: `${user.id}#${id}#retry-${Date.now()}` },
          );
        } else {
          await this.documentQueue.add(
            'process-document',
            { fileId: id, userId: user.id },
            { jobId: `${user.id}#${id}#retry-${Date.now()}` },
          );
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to queue document retry';
        await this.databaseProvider.db
          .update(Document)
          .set({
            status: DocumentStatus.FAILED,
            errorMessage: message,
            updatedAt: new Date(),
          })
          .where(and(eq(Document.id, id), eq(Document.userId, user.id)));
        this.websocketGateway.emitDocumentUpdate(user.id, {
          fileId: id, status: 'failed', errorMessage: message,
        });
        throw error;
      }

      this.websocketGateway.emitDocumentUpdate(user.id, {
        fileId: id,
        status: nextStatus,
        processingStage: 'pending',
        totalChunks: 0,
        processedChunks: 0,
      });

      return this.getDocumentById(id, user);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async deleteDocument(id: string, user: LoggedInUser) {
    try {
      const [document] = await this.databaseProvider.db
        .select()
        .from(Document)
        .where(and(eq(Document.id, id), eq(Document.userId, user.id)))
        .limit(1);

      if (!document) {
        return TResponse(
          HttpStatusCodes.NOT_FOUND,
          false,
          'Document not found',
        );
      }

      if (
        document.status !== DocumentStatus.PROCESSED &&
        document.status !== DocumentStatus.FAILED
      ) {
        return TResponse(
          HttpStatusCodes.CONFLICT,
          false,
          `A document in ${document.status} state cannot be deleted`,
        );
      }

      if (await this.hasLiveJob(id, user.id)) {
        return TResponse(
          HttpStatusCodes.CONFLICT,
          false,
          'This document still has a queued or active processing job',
        );
      }

      const storageKeys = [
        document.storageKey,
        document.processedStorageKey,
      ].filter((key): key is string => Boolean(key));
      await Promise.all(
        storageKeys.map((key) => this.storageService.deleteFile(key)),
      );

      await this.databaseProvider.db
        .delete(Document)
        .where(and(eq(Document.id, id), eq(Document.userId, user.id)));

      return TResponse(HttpStatusCodes.OK, true, 'Document deleted');
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  private async hasLiveJob(documentId: string, userId: string): Promise<boolean> {
    const liveJobStates = [
      'waiting',
      'wait',
      'active',
      'delayed',
      'prioritized',
      'waiting-children',
    ] as const;
    const [processingJobs, embeddingJobs] = await Promise.all([
      this.documentQueue.getJobs([...liveJobStates], 0, -1),
      this.embeddingQueue.getJobs([...liveJobStates], 0, -1),
    ]);

    return [...processingJobs, ...embeddingJobs].some(
      (job) => job.data.fileId === documentId && job.data.userId === userId,
    );
  }

  private async getLatestJobError(
    documentId: string,
    userId: string,
  ): Promise<string | null> {
    const [processingJobs, embeddingJobs] = await Promise.all([
      this.documentQueue.getJobs(['completed', 'failed'], 0, 199),
      this.embeddingQueue.getJobs(['completed', 'failed'], 0, 199),
    ]);
    const latestFailure = [...processingJobs, ...embeddingJobs]
      .filter(
        (job) =>
          job.data.fileId === documentId &&
          job.data.userId === userId &&
          Boolean(job.failedReason || job.stacktrace?.length),
      )
      .sort((left, right) => (right.finishedOn ?? 0) - (left.finishedOn ?? 0))[0];

    return (
      latestFailure?.failedReason ??
      latestFailure?.stacktrace?.[0]?.split('\n')[0] ??
      null
    );
  }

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

    const allowedExtensions = new Set([
      '.pdf', '.docx', '.doc', '.xlsx', '.xls', '.csv', '.md', '.markdown',
      '.html', '.htm', '.json', '.png', '.jpg', '.jpeg', '.webp', '.tif',
      '.tiff', '.bmp', '.gif', '.pptx', '.ppt', '.txt',
    ]);
    const unsupported = files.find((file) => !allowedExtensions.has(extname(file.originalname).toLowerCase()));
    if (unsupported) {
      return TResponse(HttpStatusCodes.BAD_REQUEST, false, `Unsupported file type: ${unsupported.originalname}`);
    }

    const existingUser = await this.userService.findByEmail(user.email);

    if (!existingUser) {
      return TResponse(
        HttpStatusCodes.UNAUTHORIZED,
        false,
        "You're not authorized to do this",
      );
    }

    const filesWithHash = await Promise.all(files.map(async (file) => ({
      file,
      contentHash: await this.hashUploadedFile(file),
    })));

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
            file.path ? createReadStream(file.path) : file.buffer,
            file.mimetype,
            file.size,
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

  private async hashUploadedFile(file: Express.Multer.File): Promise<string> {
    if (!file.path) {
      return createHash('sha256').update(file.buffer).digest('hex');
    }
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file.path)) {
      hash.update(chunk);
    }
    return hash.digest('hex');
  }
}
