'use client';

import { DocumentCard } from '@/components/documents/DocumentCard';
import { DocumentTable } from '@/components/documents/DocumentTable';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDocumentRealtime } from '@/contexts/DocumentRealtimeContext';
import { useToast } from '@/contexts/ToastContext';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { documentsService } from '@/services/documents.service';
import {
  DocumentItem,
  DocumentSortField,
  DocumentStatus,
  PaginatedResult,
  SortDirection,
} from '@/types';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  RotateCw,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

const STATUS_OPTIONS: Array<{ value: DocumentStatus | 'all'; label: string }> =
  [
    { value: 'all', label: 'All statuses' },
    { value: 'uploaded', label: 'Uploaded' },
    { value: 'queued', label: 'Waiting' },
    { value: 'processing', label: 'Preparing' },
    { value: 'parsed', label: 'Almost ready' },
    { value: 'processed', label: 'Ready' },
    { value: 'failed', label: 'Needs attention' },
  ];

const FILE_TYPE_OPTIONS = [
  'all',
  'PDF',
  'DOCX',
  'PPTX',
  'XLSX',
  'MD',
  'HTML',
  'CSV',
  'JSON',
  'PNG',
  'JPG',
  'JPEG',
  'WEBP',
  'TIF',
  'TIFF',
  'BMP',
  'GIF',
];

export default function DocumentsPage() {
  const { showToast } = useToast();
  const { subscribe, applyEventToDocument } = useDocumentRealtime();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'all'>(
    'all',
  );
  const [fileTypeFilter, setFileTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState<DocumentSortField>('createdAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [result, setResult] = useState<PaginatedResult<DocumentItem>>({
    items: [],
    total: 0,
    page: 1,
    pageSize,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await documentsService.list({
        search,
        status: statusFilter,
        fileType: fileTypeFilter,
        sortBy,
        sortDir,
        page,
        pageSize,
      });
      setResult(data);
    } catch (err) {
      showToast({
        title: 'Failed to load documents',
        description: getUserFacingErrorMessage(
          err,
          'We couldn’t load your documents. Please try again.',
        ),
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, fileTypeFilter, sortBy, sortDir, page, showToast]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    return subscribe((event) => {
      setResult((prev) => ({
        ...prev,
        items: prev.items.map((doc) => applyEventToDocument(doc, event)),
      }));
      if (!['failed', 'processed'].includes(event.status)) {
        setSelectedIds((prev) => {
          if (!prev.has(event.fileId)) return prev;
          const next = new Set(prev);
          next.delete(event.fileId);
          return next;
        });
      }
    });
  }, [subscribe, applyEventToDocument]);

  const handleSort = (field: DocumentSortField) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const toggleSelect = (id: string) => {
    const document = result.items.find((item) => item.id === id);
    if (!document || !['failed', 'processed'].includes(document.status)) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    const eligible = result.items.filter((doc) => ['failed', 'processed'].includes(doc.status));
    const allSelected =
      eligible.length > 0 && eligible.every((doc) => selectedIds.has(doc.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(eligible.map((doc) => doc.id)));
    }
  };

  const handleRetry = async (id: string) => {
    try {
      await documentsService.retry(id);
      showToast({
        title: 'Retry started',
        description: 'We’ll try preparing this document again.',
        variant: 'info',
      });
      void loadDocuments();
    } catch {
      showToast({
        title: 'Retry failed',
        description: 'Unable to retry this document.',
        variant: 'error',
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setActionLoading(true);
    try {
      await documentsService.delete(deleteTarget.id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deleteTarget.id);
        return next;
      });
      showToast({
        title: 'Document deleted',
        description: `${deleteTarget.name} was removed from your library.`,
        variant: 'success',
      });
      setDeleteTarget(null);
      void loadDocuments();
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    setActionLoading(true);
    try {
      const ids = result.items
        .filter((doc) => selectedIds.has(doc.id) && ['failed', 'processed'].includes(doc.status))
        .map((doc) => doc.id);
      if (ids.length === 0) return;
      await documentsService.bulkDelete(ids);
      setSelectedIds(new Set());
      setBulkDeleteOpen(false);
      showToast({
        title: `Deleted ${ids.length} document${ids.length > 1 ? 's' : ''}`,
        variant: 'success',
      });
      void loadDocuments();
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkRetry = async () => {
    const failedSelectedIds = result.items
      .filter((doc) => selectedIds.has(doc.id) && doc.status === 'failed')
      .map((doc) => doc.id);

    if (failedSelectedIds.length === 0) {
      showToast({
        title: 'No failed documents selected',
        description: 'Only documents in Failed status can be retried.',
        variant: 'warning',
      });
      return;
    }

    await documentsService.bulkRetry(failedSelectedIds);
    showToast({
      title: `Retrying ${failedSelectedIds.length} document${
        failedSelectedIds.length > 1 ? 's' : ''
      }`,
      variant: 'info',
    });
    setSelectedIds(new Set());
    void loadDocuments();
  };

  return (
    <AppShell>
      <PageHeader
        title="Document Library"
        description="Search, filter, inspect, and manage all documents in your knowledge base."
        actions={
          <Link href="/documents/upload">
            <Button
              variant="primary"
              leftIcon={<UploadCloud className="h-4 w-4" />}
            >
              Upload Documents
            </Button>
          </Link>
        }
      />

      {/* Search & Filters */}
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[#2B3142] bg-[#1B2030] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full lg:max-w-sm">
          <Input
            placeholder="Search by filename..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>

        <p className="text-[11px] text-[#9299AB] lg:ml-2">Search matches document filenames. Searching inside document content is not available yet.</p>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as DocumentStatus | 'all');
              setPage(1);
            }}
            className="h-10 rounded-lg border border-[#2B3142] bg-[#141824] px-3 text-sm text-[#F5F5FA] focus:border-[#8B6CFF] focus:outline-none"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by file type"
            value={fileTypeFilter}
            onChange={(e) => {
              setFileTypeFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-[#2B3142] bg-[#141824] px-3 text-sm text-[#F5F5FA] focus:border-[#8B6CFF] focus:outline-none"
          >
            {FILE_TYPE_OPTIONS.map((ft) => (
              <option key={ft} value={ft}>
                {ft === 'all' ? 'All file types' : ft}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8B6CFF]/40 bg-[#8B6CFF]/10 px-4 py-2.5">
          <span className="text-sm font-medium text-[#F5F5FA]">
            {selectedIds.size} selected
          </span>
          <div className="flex items-center gap-2">
            {result.items.some((doc) => selectedIds.has(doc.id) && doc.status === 'failed') && <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCw className="h-3.5 w-3.5" />}
              onClick={() => void handleBulkRetry()}
            >
              Retry failed
            </Button>}
            {result.items.some((doc) => selectedIds.has(doc.id) && ['failed', 'processed'].includes(doc.status)) && <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setBulkDeleteOpen(true)}
            >
              Delete selected
            </Button>}
          </div>
        </div>
      )}

      {/* Document List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No matching documents"
          description={
            search || statusFilter !== 'all' || fileTypeFilter !== 'all'
              ? 'Try adjusting your search or filter criteria.'
              : 'Upload your first document to search and ask questions about it in a project.'
          }
          action={
            search || statusFilter !== 'all' || fileTypeFilter !== 'all' ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                  setFileTypeFilter('all');
                  setPage(1);
                }}
              >
                Reset filters
              </Button>
            ) : (
              <Link href="/documents/upload">
                <Button variant="primary">Upload Documents</Button>
              </Link>
            )
          }
        />
      ) : (
        <>
          <DocumentTable
            documents={result.items}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
            sortBy={sortBy}
            sortDir={sortDir}
            onSort={handleSort}
            onRetry={(id) => void handleRetry(id)}
            onDelete={setDeleteTarget}
          />

          {/* Mobile / Tablet Card Grid */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {result.items.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                selected={selectedIds.has(doc.id)}
                onToggleSelect={toggleSelect}
                onRetry={(id) => void handleRetry(id)}
                onDelete={setDeleteTarget}
              />
            ))}
          </div>

          {/* Pagination */}
          <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row text-xs text-[#9299AB]">
            <span>
              Showing page {result.page} of {result.totalPages} ({result.total}{' '}
              total documents)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={result.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={result.page >= result.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(result.totalPages, p + 1))
                }
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete document?"
        description={`"${deleteTarget?.name}" will be permanently removed from your library and any linked projects.`}
        confirmLabel="Delete"
        loading={actionLoading}
      />

      <ConfirmationDialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={handleBulkDelete}
        title={`Delete ${selectedIds.size} documents?`}
        description="Selected documents will be permanently deleted from your library and linked projects."
        confirmLabel="Delete all"
        loading={actionLoading}
      />
    </AppShell>
  );
}
