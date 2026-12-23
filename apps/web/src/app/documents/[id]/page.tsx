'use client';

import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  getStageLabel,
  StatusIndicator,
} from '@/components/ui/StatusIndicator';
import { useDocumentRealtime } from '@/contexts/DocumentRealtimeContext';
import { useToast } from '@/contexts/ToastContext';
import {
  DOCUMENT_FAILURE_MESSAGE,
  getUserFacingErrorMessage,
} from '@/lib/user-facing-errors';
import {
  formatDateTime,
  formatFileSize,
  getFileTypeLabel,
} from '@/lib/format';
import { documentsService } from '@/services/documents.service';
import { DocumentItem, DocumentProcessingStage } from '@/types';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Database,
  FileCode2,
  FileText,
  Layers,
  RotateCw,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const STAGES: DocumentProcessingStage[] = [
  'parsing',
  'chunking',
  'embedding',
  'completed',
];

export default function DocumentDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();
  const { subscribe, applyEventToDocument } = useDocumentRealtime();

  const [doc, setDoc] = useState<DocumentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const loadDocument = useCallback(async () => {
    if (!params.id) {
      return;
    }
    setLoading(true);
    try {
      const found = await documentsService.getById(params.id);
      setDoc(found);
    } catch (error) {
      showToast({
        title: 'Unable to load document',
        description: getUserFacingErrorMessage(
          error,
          'We couldn’t load this document. Please try again.',
        ),
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [params.id, showToast]);

  useEffect(() => {
    void loadDocument();
  }, [loadDocument]);

  useEffect(() => {
    return subscribe((event) => {
      setDoc((prev) => (prev ? applyEventToDocument(prev, event) : prev));
    });
  }, [subscribe, applyEventToDocument]);

  const handleRetry = async () => {
    if (!doc) {
      return;
    }
    setRetrying(true);
    try {
      const updated = await documentsService.retry(doc.id);
      if (updated) {
        setDoc(updated);
      }
      showToast({
        title: 'Processing re-queued',
        description: `${doc.name} has been queued for another attempt.`,
        variant: 'info',
      });
    } catch (error) {
      showToast({
        title: 'Unable to retry document',
        description: getUserFacingErrorMessage(
          error,
          'We couldn’t retry this document. Please try again.',
        ),
        variant: 'error',
      });
    } finally {
      setRetrying(false);
    }
  };

  const handleDelete = async () => {
    if (!doc) {
      return;
    }
    setDeleting(true);
    try {
      await documentsService.delete(doc.id);
      showToast({
        title: 'Document deleted',
        description: `${doc.name} was permanently removed.`,
        variant: 'success',
      });
      router.push('/documents');
    } catch (error) {
      showToast({
        title: 'Unable to delete document',
        description: getUserFacingErrorMessage(
          error,
          'We couldn’t delete this document. Please try again.',
        ),
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppShell>
    );
  }

  if (!doc) {
    return (
      <AppShell>
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="Document not found"
          description="This document may have been deleted or you do not have access to it."
          action={
            <Link href="/documents">
              <Button variant="primary">Back to Library</Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  const stage = doc.progress.processingStage;
  const stageLabel = doc.status === 'failed' ? 'Failed' : getStageLabel(stage);
  const activeStageIndex = STAGES.indexOf(stage);
  const isParsing = stage === 'parsing' && doc.status === 'processing';
  const hasChunks = doc.progress.totalChunks > 0;
  const progressPercent =
    doc.status === 'failed'
      ? 0
      : stage === 'completed'
      ? 100
      : stage === 'embedding' && hasChunks
        ? Math.round((doc.progress.processedChunks / doc.progress.totalChunks) * 100)
        : stage === 'chunking'
          ? 45
          : 0;

  return (
    <AppShell>
      <PageHeader
        title={doc.name}
        description={`Uploaded ${formatDateTime(doc.createdAt)}`}
        breadcrumb={
          <Link
            href="/documents"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9299AB] hover:text-[#F5F5FA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Document Library</span>
          </Link>
        }
        actions={
          <>
            {doc.status === 'failed' && (
              <Button
                variant="primary"
                leftIcon={<RotateCw className="h-4 w-4" />}
                onClick={() => void handleRetry()}
                loading={retrying}
              >
                Retry Processing
              </Button>
            )}
            {(doc.status === 'processed' || doc.status === 'failed') && <Button
              variant="danger"
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => setDeleteOpen(true)}
            >
              Delete
            </Button>}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: Pipeline Status & Output */}
        <div className="space-y-6 lg:col-span-2">
          {/* Error Banner */}
          {doc.status === 'failed' && (
            <div className="flex items-start gap-3 rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FB7185]" />
              <div>
                <h2 className="text-sm font-semibold text-[#FB7185]">
                  Processing Failed
                </h2>
                <p className="mt-1 text-sm text-[#F5F5FA]/90">
                  {DOCUMENT_FAILURE_MESSAGE}
                </p>
              </div>
            </div>
          )}

          {/* Processing Stage & Progress */}
          <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F5F5FA]">
                  Processing Pipeline
                </h2>
                <p className="text-xs text-[#9299AB]">
                  Current stage:{' '}
                  <span className="font-medium text-[#F5F5FA]">
                    {stageLabel}
                  </span>
                </p>
              </div>
              <StatusIndicator status={doc.status} stage={stage} />
            </div>

            {/* Stage Stepper */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {STAGES.map((item, idx) => {
                const isDone =
                  stage === 'completed' || activeStageIndex > idx;
                const isCurrent = stage === item && doc.status !== 'failed';

                return (
                  <div
                    key={item}
                    className={`rounded-xl border p-3 transition-colors ${
                      isCurrent
                        ? 'border-[#8B6CFF] bg-[#8B6CFF]/12'
                        : isDone
                          ? 'border-[#34D399]/30 bg-[#34D399]/10'
                          : 'border-[#2B3142] bg-[#141824]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#F5F5FA]">
                        {getStageLabel(item)}
                      </span>
                      {isDone && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#9299AB]">
                      {isDone
                        ? 'Done'
                        : isCurrent
                          ? 'In progress'
                          : 'Waiting'}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9299AB]">
                  {doc.status === 'failed'
                    ? 'Processing failed'
                    : isParsing
                    ? 'Docling is parsing document structure (indeterminate)…'
                    : stage === 'embedding' && hasChunks
                      ? `Embedding chunks (${doc.progress.processedChunks} / ${doc.progress.totalChunks})`
                      : stage === 'completed'
                        ? 'All chunks embedded and stored in pgvector'
                        : 'Waiting in queue'}
                </span>
                {!isParsing && (
                  <span className="font-medium text-[#F5F5FA] tabular-nums">
                    {progressPercent}%
                  </span>
                )}
              </div>
              <ProgressBar
                value={progressPercent}
                indeterminate={isParsing || doc.status === 'queued'}
                variant={
                  doc.status === 'failed'
                    ? 'error'
                    : doc.status === 'processed'
                      ? 'success'
                      : 'accent'
                }
              />
            </div>
          </section>

          {/* Chunk Statistics & Processed Preview */}
          <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#8B6CFF]" />
              <h2 className="text-base font-semibold text-[#F5F5FA]">
                Processed Output & Chunk Statistics
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <MetricBox
                label="Total Chunks"
                value={
                  doc.progress.totalChunks > 0
                    ? String(doc.progress.totalChunks)
                    : '—'
                }
              />
              <MetricBox
                label="Embedded Chunks"
                value={
                  doc.progress.totalChunks > 0
                    ? `${doc.progress.processedChunks} / ${doc.progress.totalChunks}`
                    : '—'
                }
              />
              <MetricBox
                label="Estimated Tokens"
                value={
                  doc.tokenCount ? doc.tokenCount.toLocaleString() : '—'
                }
              />
            </div>

            {doc.markdownPreview ? (
              <div className="rounded-xl border border-[#2B3142] bg-[#141824] p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-medium text-[#9299AB]">
                  <FileCode2 className="h-3.5 w-3.5 text-[#8B6CFF]" />
                  <span>Normalized Markdown Preview</span>
                </div>
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-[#F5F5FA]/90">
                  {doc.markdownPreview}
                </pre>
              </div>
            ) : (
              <p className="text-xs text-[#9299AB]">
                Normalized Markdown preview will appear once Docling parsing
                completes.
              </p>
            )}
          </section>
        </div>

        {/* Right Column: File Metadata */}
        <aside className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5 h-fit space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#8B6CFF]" />
            <h2 className="text-base font-semibold text-[#F5F5FA]">
              Document Metadata
            </h2>
          </div>

          <dl className="space-y-3 text-sm">
            <MetadataRow
              label="File Type"
              value={
                <Badge variant="default">
                  {getFileTypeLabel(doc.mimeType, doc.name)}
                </Badge>
              }
            />
            <MetadataRow label="Size" value={formatFileSize(doc.size)} />
            <MetadataRow
              label="Uploaded"
              value={formatDateTime(doc.createdAt)}
            />
            <MetadataRow
              label="Processed"
              value={
                doc.processedAt ? formatDateTime(doc.processedAt) : 'Pending'
              }
            />
            <MetadataRow
              label="Docling Task ID"
              value={
                <span className="font-mono text-xs text-[#9299AB]">
                  {doc.doclingTaskId ?? '—'}
                </span>
              }
            />
            <MetadataRow
              label="Content Hash"
              value={
                <span className="font-mono text-xs text-[#9299AB]">
                  {doc.contentHash.slice(0, 14)}…
                </span>
              }
            />
            <MetadataRow
              label="Storage Key"
              value={
                <span className="block truncate font-mono text-xs text-[#9299AB]">
                  {doc.storageKey}
                </span>
              }
            />
          </dl>
        </aside>
      </div>

      <ConfirmationDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete document?"
        description={`"${doc.name}" and all generated chunks will be permanently deleted.`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </AppShell>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#2B3142] bg-[#141824] p-3.5">
      <p className="text-xs text-[#9299AB]">{label}</p>
      <p className="mt-1 text-lg font-semibold text-[#F5F5FA] tabular-nums">
        {value}
      </p>
    </div>
  );
}

function MetadataRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-[#2B3142] pb-2.5 last:border-b-0 last:pb-0">
      <dt className="text-xs text-[#9299AB]">{label}</dt>
      <dd className="text-sm font-medium text-[#F5F5FA]">{value}</dd>
    </div>
  );
}
