import { DocumentStatus } from '@/database/schema/document.model.js';

export interface TDocumentModel {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  storageKey: string;
  status: DocumentStatus;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
  processedAt?: Date;
}
