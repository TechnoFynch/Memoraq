'use client';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import {
  formatDate,
  formatFileSize,
  getFileTypeLabel,
} from '@/lib/format';
import { DocumentItem } from '@/types';
import { Eye, FileText, RotateCw, Trash2 } from 'lucide-react';
import Link from 'next/link';

export interface DocumentCardProps {
  document: DocumentItem;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onRetry?: (id: string) => void;
  onDelete?: (doc: DocumentItem) => void;
}

export function DocumentCard({
  document,
  selected = false,
  onToggleSelect,
  onRetry,
  onDelete,
}: DocumentCardProps) {
  const showEmbeddingProgress =
    document.status === 'processing' &&
    document.progress.processingStage === 'embedding' &&
    document.progress.totalChunks > 0;
  const pct = showEmbeddingProgress
    ? Math.round(
        (document.progress.processedChunks / document.progress.totalChunks) *
          100,
      )
    : 0;

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        selected
          ? 'border-[#8B6CFF]/60 bg-[#8B6CFF]/10'
          : 'border-[#2B3142] bg-[#1B2030]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {onToggleSelect && (
            <input
              type="checkbox"
              checked={selected}
              disabled={!['failed', 'processed'].includes(document.status)}
              onChange={() => onToggleSelect(document.id)}
              aria-label={`Select ${document.name}`}
              className="mt-1 h-4 w-4 shrink-0 rounded border-[#2B3142] bg-[#10131B] accent-[#8B6CFF] cursor-pointer"
            />
          )}
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2B3142] bg-[#22283A] text-[#8B6CFF]">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <Link
              href={`/documents/${document.id}`}
              className="block truncate text-sm font-medium text-[#F5F5FA] hover:text-[#8B6CFF]"
            >
              {document.name}
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9299AB]">
              <Badge variant="default">
                {getFileTypeLabel(document.mimeType, document.name)}
              </Badge>
              <span>{formatFileSize(document.size)}</span>
              <span>·</span>
              <span>{formatDate(document.createdAt)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <StatusIndicator
          status={document.status}
          stage={document.progress.processingStage}
        />
        <div className="flex items-center gap-1.5">
          <Link href={`/documents/${document.id}`}>
            <Button variant="ghost" size="sm">
              <Eye className="h-3.5 w-3.5" />
              Details
            </Button>
          </Link>
          {document.status === 'failed' && onRetry && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onRetry(document.id)}
            >
              <RotateCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          )}
          {onDelete && (document.status === 'processed' || document.status === 'failed') && (
            <button
              type="button"
              onClick={() => onDelete(document)}
              aria-label={`Delete ${document.name}`}
              className="rounded-lg p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-[#FB7185] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {showEmbeddingProgress && (
        <div className="mt-3 space-y-1">
          <ProgressBar value={pct} size="sm" />
          <p className="text-[11px] text-[#9299AB]">
            Embedding {document.progress.processedChunks} of{' '}
            {document.progress.totalChunks} chunks
          </p>
        </div>
      )}
    </div>
  );
}
