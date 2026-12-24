import { Job } from 'bullmq';

interface TFileProcessingJob {
  data: {
    fileId: string;
    userId: string;
  };
}

export type FileProcessingJob = Job & TFileProcessingJob;
export type FileEmbeddingJob = Job & TFileProcessingJob;

export interface ProcessedDocumentPayload {
  taskId: string;
  fileId: string;
  userId: string;
  markdown: string;
  json: Record<string, unknown> | null;
  processedAt: string;
}

export interface EmbedDocumentInput {
  fileId: string;
  userId: string;
  payload: ProcessedDocumentPayload;
}

export interface MarkdownChunk {
  chunkIndex: number;
  content: string;
  headingPath: string | null;
  tokenCount: number;
}

export interface EmbedDocumentResult {
  fileId: string;
  userId: string;
  totalChunks: number;
}

export interface ProcessDocumentInput {
  fileId: string;
  userId: string;
  buffer: Buffer;
  filename: string;
  mimeType: string;
  existingTaskId?: string | null;
  onProgress?: (percentage: number) => Promise<void>;
}

export interface NormalizedDoclingResult {
  taskId: string;
  fileId: string;
  userId: string;
  markdown: string;
  json: Record<string, unknown> | null;
  storageKey: string;
  processedAt: Date;
}

export interface DoclingAsyncSubmitResponse {
  task_id: string;
  task_status?: string;
}

export interface DoclingStatusResponse {
  task_id: string;
  task_status: string;
  error_message?: string;
}

export interface DoclingResultResponse {
  document?: {
    md_content?: unknown;
    json_content?: unknown;
  };
  status?: string;
  errors?: unknown[];
}
