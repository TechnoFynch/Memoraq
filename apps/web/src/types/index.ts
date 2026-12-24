export type DocumentStatus =
  | 'uploaded'
  | 'queued'
  | 'processing'
  | 'parsed'
  | 'processed'
  | 'failed';

export type DocumentProcessingStage =
  | 'pending'
  | 'parsing'
  | 'chunking'
  | 'embedding'
  | 'completed';

export interface User {
  id: string;
  name: string;
  email: string;
  role?: string;
  createdAt: string;
  isEmailVerified?: boolean;
}

export interface DocumentProgressInfo {
  processingStage: DocumentProcessingStage;
  totalChunks: number;
  processedChunks: number;
  updatedAt: string;
}

export interface DocumentItem {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  storageKey: string;
  processedStorageKey?: string | null;
  doclingTaskId?: string | null;
  contentHash: string;
  status: DocumentStatus;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  processedAt?: string | null;
  progress: DocumentProgressInfo;
  projectIds: string[];
  tokenCount?: number;
  pageCount?: number;
  markdownPreview?: string;
  markdownPreviewTruncated?: boolean;
}

export interface ProjectItem {
  id: string;
  userId: string;
  name: string;
  description?: string;
  documentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatConversation {
  id: string;
  userId: string;
  projectId: string;
  summary: string | null;
  messageCount: number;
  summarizedThroughMessageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  sourceChunkIds: string[] | null;
  createdAt: string;
  sources?: ChatSource[];
  generatedFile?: { id: string; name: string; mimeType: string };
}

export interface ChatSource { id: string; documentId: string; documentName: string; headingPath: string | null; content: string; }

export interface ConversationWithMessages extends ChatConversation {
  messages: ChatMessage[];
}

export interface ApiResponse<T = unknown> {
  statusCode: number;
  success: boolean;
  message: string;
  data?: T;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type DocumentSortField = 'name' | 'createdAt' | 'size';
export type SortDirection = 'asc' | 'desc';

export interface DocumentQueryParams {
  search?: string;
  status?: DocumentStatus | 'all';
  fileType?: string;
  sortBy?: DocumentSortField;
  sortDir?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface WebSocketDocumentEvent {
  fileId: string;
  projectId?: string;
  status: DocumentStatus;
  processingStage?: DocumentProcessingStage;
  progress?: number;
  processedChunks?: number;
  totalChunks?: number;
  errorMessage?: string | null;
}

export type UploadItemStatus =
  | 'pending'
  | 'uploading'
  | 'success'
  | 'duplicate'
  | 'error'
  | 'cancelled';

export interface QueuedUploadFile {
  id: string;
  file: File;
  progress: number;
  status: UploadItemStatus;
  error?: string;
  documentId?: string;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'warning' | 'info';
}
