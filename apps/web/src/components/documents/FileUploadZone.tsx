'use client';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useToast } from '@/contexts/ToastContext';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { formatFileSize } from '@/lib/format';
import { uploadService } from '@/services/upload.service';
import { DocumentItem, QueuedUploadFile } from '@/types';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileText,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const ACCEPTED_EXTENSIONS = [
  '.pdf',
  '.docx',
  '.doc',
  '.pptx',
  '.ppt',
  '.xlsx',
  '.xls',
  '.md',
  '.html',
  '.htm',
  '.csv',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.tiff',
  '.tif',
  '.bmp',
  '.gif',
  '.json',
];

export interface FileUploadZoneProps {
  onUploadComplete?: (uploadedDocs: DocumentItem[]) => void;
}

export function FileUploadZone({ onUploadComplete }: FileUploadZoneProps) {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const [queue, setQueue] = useState<QueuedUploadFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateFile = (file: File): string | null => {
    const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
    if (!ACCEPTED_EXTENSIONS.includes(ext)) {
      return `Unsupported file type (${ext || 'unknown'})`;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return `File exceeds 50 MB limit (${formatFileSize(file.size)})`;
    }
    if (file.size === 0) {
      return 'File is empty';
    }
    return null;
  };

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) {
      return;
    }

    const incoming = Array.from(fileList);
    const additions: QueuedUploadFile[] = [];

    for (const file of incoming) {
      const duplicateInQueue = queue.some(
        (item) =>
          item.file.name === file.name &&
          item.file.size === file.size &&
          item.status !== 'cancelled',
      );
      if (duplicateInQueue) {
        additions.push({
          id: `up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          progress: 0,
          status: 'duplicate',
          error: 'Already queued in this upload batch',
        });
        continue;
      }

      const validationError = validateFile(file);
      additions.push({
        id: `up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        progress: 0,
        status: validationError ? 'error' : 'pending',
        error: validationError ?? undefined,
      });
    }

    setQueue((prev) => [...prev, ...additions]);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const removeFile = (id: string) => {
    controllersRef.current.get(id)?.abort();
    controllersRef.current.delete(id);
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const cancelFile = (id: string) => {
    controllersRef.current.get(id)?.abort();
    controllersRef.current.delete(id);
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: 'cancelled', error: 'Upload cancelled' }
          : item,
      ),
    );
  };

  const handleSubmit = async () => {
    const pendingItems = queue.filter((item) => item.status === 'pending');
    if (pendingItems.length === 0) {
      return;
    }

    setIsSubmitting(true);
    const uploadedDocs: DocumentItem[] = [];
    let successCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;

    await Promise.all(
      pendingItems.map(async (item) => {
        const controller = new AbortController();
        controllersRef.current.set(item.id, controller);

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'uploading', progress: 5 } : q,
          ),
        );

        try {
          const result = await uploadService.uploadFile({
            file: item.file,
            signal: controller.signal,
            onProgress: (percent) => {
              setQueue((prev) =>
                prev.map((q) =>
                  q.id === item.id ? { ...q, progress: percent } : q,
                ),
              );
            },
          });

          controllersRef.current.delete(item.id);

          if (result.success) {
            successCount += 1;
            if (result.document) {
              uploadedDocs.push(result.document);
            }
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? {
                      ...q,
                      status: 'success',
                      progress: 100,
                      documentId: result.document?.id,
                    }
                  : q,
              ),
            );
          } else if (result.isDuplicate) {
            duplicateCount += 1;
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? {
                      ...q,
                      status: 'duplicate',
                      error: result.message,
                    }
                  : q,
              ),
            );
          } else {
            errorCount += 1;
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? {
                      ...q,
                      status: 'error',
                      error: result.message,
                    }
                  : q,
              ),
            );
          }
        } catch (err) {
          controllersRef.current.delete(item.id);
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          errorCount += 1;
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    status: 'error',
                    error: getUserFacingErrorMessage(
                      err,
                      'We couldn’t upload this file. Please try again.',
                    ),
                  }
                : q,
            ),
          );
        }
      }),
    );

    setIsSubmitting(false);

    if (successCount > 0) {
      showToast({
        title: `${successCount} file${successCount > 1 ? 's' : ''} uploaded`,
        description: 'Your files are being prepared for search and chat.',
        variant: 'success',
      });
      onUploadComplete?.(uploadedDocs);
    }
    if (duplicateCount > 0) {
      showToast({
        title: `${duplicateCount} duplicate file${duplicateCount > 1 ? 's' : ''} skipped`,
        description: 'Identical content already exists in your library.',
        variant: 'warning',
      });
    }
    if (errorCount > 0) {
      showToast({
        title: `${errorCount} upload${errorCount > 1 ? 's' : ''} failed`,
        description: 'Review individual file errors below.',
        variant: 'error',
      });
    }
  };

  const pendingCount = queue.filter((i) => i.status === 'pending').length;

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload documents dropzone"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all cursor-pointer ${
          isDragging
            ? 'border-[#8B6CFF] bg-[#8B6CFF]/10'
            : 'border-[#2B3142] bg-[#1B2030]/70 hover:border-[#8B6CFF]/60 hover:bg-[#1B2030]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_EXTENSIONS.join(',')}
          onChange={(e) => addFiles(e.target.files)}
          className="hidden"
        />
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#2B3142] bg-[#22283A] text-[#8B6CFF]">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-[#F5F5FA]">
          Drop files here or{' '}
          <span className="text-[#8B6CFF] underline underline-offset-4">
            browse your computer
          </span>
        </p>
        <p className="mt-1.5 text-xs text-[#9299AB]">
          PDF, DOCX, PPTX, XLSX, Markdown, HTML, CSV, JSON, or images up to 50 MB each
        </p>
      </div>

      {queue.length > 0 && (
        <div className="rounded-xl border border-[#2B3142] bg-[#1B2030] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B3142] px-4 py-3">
            <span className="text-xs font-medium text-[#9299AB]">
              {queue.length} file{queue.length > 1 ? 's' : ''} selected
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setQueue([])}
                disabled={isSubmitting}
              >
                Clear list
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleSubmit()}
                disabled={pendingCount === 0}
                loading={isSubmitting}
              >
                Upload {pendingCount > 0 ? `(${pendingCount})` : ''}
              </Button>
            </div>
          </div>

          <ul className="divide-y divide-[#2B3142]">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3 flex-1">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#22283A] text-[#9299AB]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-[#F5F5FA]">
                        {item.file.name}
                      </p>
                      <span className="text-xs text-[#9299AB]">
                        {formatFileSize(item.file.size)}
                      </span>
                      {item.status === 'success' && (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Uploaded
                        </Badge>
                      )}
                      {item.status === 'duplicate' && (
                        <Badge variant="warning">
                          <Copy className="h-3 w-3" />
                          Duplicate
                        </Badge>
                      )}
                      {item.status === 'error' && (
                        <Badge variant="error">
                          <AlertCircle className="h-3 w-3" />
                          Failed
                        </Badge>
                      )}
                      {item.status === 'cancelled' && (
                        <Badge variant="default">Cancelled</Badge>
                      )}
                    </div>

                    {item.status === 'uploading' && (
                      <div className="mt-2 flex items-center gap-2.5">
                        <ProgressBar
                          value={item.progress}
                          size="sm"
                          label={`Uploading ${item.file.name}`}
                        />
                        <span className="w-9 text-right text-xs text-[#9299AB] tabular-nums">
                          {item.progress}%
                        </span>
                      </div>
                    )}

                    {item.error && (
                      <p
                        className={`mt-1 text-xs ${
                          item.status === 'duplicate'
                            ? 'text-[#FBBF24]'
                            : 'text-[#FB7185]'
                        }`}
                      >
                        {item.error}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  {item.status === 'uploading' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => cancelFile(item.id)}
                      aria-label={`Cancel upload for ${item.file.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </Button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => removeFile(item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="rounded-lg p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-[#FB7185] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
