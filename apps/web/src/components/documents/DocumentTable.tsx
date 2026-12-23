'use client';

import { Badge } from '@/components/ui/Badge';
import { Dropdown } from '@/components/ui/Dropdown';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import {
  formatDate,
  formatFileSize,
  getFileTypeLabel,
} from '@/lib/format';
import {
  DocumentItem,
  DocumentSortField,
  SortDirection,
} from '@/types';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  FileText,
  MoreVertical,
  RotateCw,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';

export interface DocumentTableProps {
  documents: DocumentItem[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  sortBy: DocumentSortField;
  sortDir: SortDirection;
  onSort: (field: DocumentSortField) => void;
  onRetry: (id: string) => void;
  onDelete: (doc: DocumentItem) => void;
}

export function DocumentTable({
  documents,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  sortBy,
  sortDir,
  onSort,
  onRetry,
  onDelete,
}: DocumentTableProps) {
  const selectableDocuments = documents.filter((doc) => ['failed', 'processed'].includes(doc.status));
  const allSelected =
    selectableDocuments.length > 0 && selectableDocuments.every((doc) => selectedIds.has(doc.id));

  const renderSortIcon = (field: DocumentSortField) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-[#9299AB]/60" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#8B6CFF]" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#8B6CFF]" />
    );
  };

  return (
    <div className="hidden md:block overflow-x-auto rounded-xl border border-[#2B3142] bg-[#1B2030]">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-[#2B3142] bg-[#141824]/70 text-xs font-medium text-[#9299AB]">
            <th className="w-11 px-4 py-3">
              <input
                type="checkbox"
                checked={allSelected}
                disabled={selectableDocuments.length === 0}
                onChange={onToggleSelectAll}
                aria-label="Select all documents on page"
                className="h-4 w-4 rounded border-[#2B3142] bg-[#10131B] accent-[#8B6CFF] cursor-pointer"
              />
            </th>
            <th className="px-4 py-3">
              <button
                type="button"
                onClick={() => onSort('name')}
                className="inline-flex items-center gap-1.5 hover:text-[#F5F5FA] cursor-pointer"
              >
                <span>Name</span>
                {renderSortIcon('name')}
              </button>
            </th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">
              <button
                type="button"
                onClick={() => onSort('size')}
                className="inline-flex items-center gap-1.5 hover:text-[#F5F5FA] cursor-pointer"
              >
                <span>Size</span>
                {renderSortIcon('size')}
              </button>
            </th>
            <th className="px-4 py-3">
              <button
                type="button"
                onClick={() => onSort('createdAt')}
                className="inline-flex items-center gap-1.5 hover:text-[#F5F5FA] cursor-pointer"
              >
                <span>Uploaded</span>
                {renderSortIcon('createdAt')}
              </button>
            </th>
            <th className="px-4 py-3">Status</th>
            <th className="w-14 px-4 py-3 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#2B3142]">
          {documents.map((doc) => {
            const isSelected = selectedIds.has(doc.id);
            const showInlineProgress =
              doc.status === 'processing' &&
              doc.progress.processingStage === 'embedding' &&
              doc.progress.totalChunks > 0;
            const pct = showInlineProgress
              ? Math.round(
                  (doc.progress.processedChunks / doc.progress.totalChunks) *
                    100,
                )
              : 0;

            return (
              <tr
                key={doc.id}
                className={`transition-colors ${
                  isSelected
                    ? 'bg-[#8B6CFF]/10'
                    : 'hover:bg-[#22283A]/60'
                }`}
              >
                <td className="px-4 py-3.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={!['failed', 'processed'].includes(doc.status)}
                    onChange={() => onToggleSelect(doc.id)}
                    aria-label={`Select ${doc.name}`}
                    className="h-4 w-4 rounded border-[#2B3142] bg-[#10131B] accent-[#8B6CFF] cursor-pointer"
                  />
                </td>
                <td className="px-4 py-3.5 max-w-xs">
                  <Link
                    href={`/documents/${doc.id}`}
                    className="group flex items-center gap-3 min-w-0"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#22283A] border border-[#2B3142] text-[#8B6CFF]">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#F5F5FA] group-hover:text-[#8B6CFF] transition-colors">
                        {doc.name}
                      </p>
                      {showInlineProgress && (
                        <div className="mt-1 flex items-center gap-2">
                          <ProgressBar
                            value={pct}
                            size="sm"
                            className="w-24"
                          />
                          <span className="text-[11px] text-[#9299AB] tabular-nums">
                            {doc.progress.processedChunks}/
                            {doc.progress.totalChunks} chunks
                          </span>
                        </div>
                      )}
                    </div>
                  </Link>
                </td>
                <td className="px-4 py-3.5">
                  <Badge variant="default">
                    {getFileTypeLabel(doc.mimeType, doc.name)}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-[#9299AB] tabular-nums">
                  {formatFileSize(doc.size)}
                </td>
                <td className="px-4 py-3.5 text-[#9299AB]">
                  {formatDate(doc.createdAt)}
                </td>
                <td className="px-4 py-3.5">
                  <StatusIndicator
                    status={doc.status}
                    stage={doc.progress.processingStage}
                  />
                </td>
                <td className="px-4 py-3.5 text-right">
                  <Dropdown
                    trigger={
                      <button
                        type="button"
                        aria-label={`Actions for ${doc.name}`}
                        className="rounded-lg p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-[#F5F5FA] cursor-pointer"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                    }
                    items={[
                      {
                        id: 'view',
                        label: 'View details',
                        icon: <Eye className="h-3.5 w-3.5" />,
                        onClick: () => {
                          window.location.href = `/documents/${doc.id}`;
                        },
                      },
                      ...(doc.status === 'failed'
                        ? [
                            {
                              id: 'retry',
                              label: 'Retry processing',
                              icon: <RotateCw className="h-3.5 w-3.5" />,
                              onClick: () => onRetry(doc.id),
                            },
                          ]
                        : []),
                      ...(doc.status === 'processed' || doc.status === 'failed' ? [{
                        id: 'delete',
                        label: 'Delete',
                        icon: <Trash2 className="h-3.5 w-3.5" />,
                        danger: true,
                        onClick: () => onDelete(doc),
                      }] : []),
                    ]}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
