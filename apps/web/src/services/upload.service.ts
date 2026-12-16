import { getAccessToken } from '@/lib/auth';
import { env } from '@/lib/env';
import {
  getMockDocumentsStore,
  MOCK_DEMO_USER,
  saveMockDocumentsStore,
} from '@/lib/mock-data';
import { ApiResponse, DocumentItem } from '@/types';

export interface UploadSingleFileOptions {
  file: File;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

export interface UploadSingleFileResult {
  success: boolean;
  isDuplicate?: boolean;
  message: string;
  document?: DocumentItem;
}

async function computeSha256Hex(file: File): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${file.name}-${file.size}-${file.lastModified}`;
}

export const uploadService = {
  async uploadFile({
    file,
    signal,
    onProgress,
  }: UploadSingleFileOptions): Promise<UploadSingleFileResult> {
    if (signal?.aborted) {
      throw new DOMException('Upload aborted', 'AbortError');
    }

    if (!env.useMockApi && env.apiBaseUrl) {
      return new Promise<UploadSingleFileResult>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const formData = new FormData();
        formData.append('files', file);

        const abortHandler = () => {
          xhr.abort();
          reject(new DOMException('Upload aborted', 'AbortError'));
        };
        signal?.addEventListener('abort', abortHandler, { once: true });

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && onProgress) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        };

        xhr.onload = () => {
          signal?.removeEventListener('abort', abortHandler);
          let parsed: ApiResponse<{
            files?: string[];
            documents?: DocumentItem[];
          }> | null = null;
          try {
            parsed = JSON.parse(xhr.responseText) as ApiResponse<{
              files?: string[];
              documents?: DocumentItem[];
            }>;
          } catch {
            parsed = null;
          }

          if (xhr.status === 409) {
            resolve({
              success: false,
              isDuplicate: true,
              message:
                parsed?.message ?? 'This document already exists on the server',
            });
            return;
          }

          if (xhr.status >= 200 && xhr.status < 300 && parsed?.success !== false) {
            onProgress?.(100);
            resolve({
              success: true,
              message: parsed?.message ?? 'Uploaded successfully',
              document: parsed?.data?.documents?.[0],
            });
            return;
          }

          resolve({
            success: false,
            message:
              parsed?.message ?? `Upload failed with status ${xhr.status}`,
          });
        };

        xhr.onerror = () => {
          signal?.removeEventListener('abort', abortHandler);
          resolve({
            success: false,
            message: 'Network error while uploading file',
          });
        };

        xhr.open('POST', `${env.apiBaseUrl}/documents/upload`);
        const token = getAccessToken();
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }
        xhr.send(formData);
      });
    }

    // Mock upload with incremental progress, abort support, and SHA-256 duplicate check
    const contentHash = await computeSha256Hex(file);
    const existingDocs = getMockDocumentsStore();
    const duplicate = existingDocs.find(
      (d) =>
        d.contentHash === contentHash ||
        (d.name === file.name && d.size === file.size),
    );

    for (let pct = 15; pct <= 90; pct += 25) {
      if (signal?.aborted) {
        throw new DOMException('Upload aborted', 'AbortError');
      }
      onProgress?.(pct);
      await new Promise((r) => setTimeout(r, 180));
    }

    if (duplicate) {
      onProgress?.(100);
      return {
        success: false,
        isDuplicate: true,
        message: 'This document already exists on the server (409 Conflict)',
      };
    }

    onProgress?.(100);
    const now = new Date().toISOString();
    const newDoc: DocumentItem = {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: MOCK_DEMO_USER.id,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      storageKey: `users/${MOCK_DEMO_USER.id}/documents/${crypto.randomUUID?.() ?? Date.now()}`,
      processedStorageKey: null,
      doclingTaskId: null,
      contentHash,
      status: 'queued',
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
      processedAt: null,
      progress: {
        processingStage: 'pending',
        totalChunks: 0,
        processedChunks: 0,
        updatedAt: now,
      },
      projectIds: [],
    };

    saveMockDocumentsStore([newDoc, ...existingDocs]);

    return {
      success: true,
      message: 'Uploaded and queued for processing',
      document: newDoc,
    };
  },
};
