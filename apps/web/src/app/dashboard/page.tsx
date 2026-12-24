'use client';

import { FileUploadZone } from '@/components/documents/FileUploadZone';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  getStageLabel,
  StatusIndicator,
} from '@/components/ui/StatusIndicator';
import { useAuth } from '@/contexts/AuthContext';
import { useDocumentRealtime } from '@/contexts/DocumentRealtimeContext';
import { useToast } from '@/contexts/ToastContext';
import {
  formatFileSize,
  formatRelativeTime,
  getFileTypeLabel,
} from '@/lib/format';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { documentsService } from '@/services/documents.service';
import { projectsService } from '@/services/projects.service';
import { DocumentItem, ProjectItem } from '@/types';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  FolderKanban,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

export default function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { subscribe, applyEventToDocument } = useDocumentRealtime();

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docs, prjs] = await Promise.all([
        documentsService.listAll(),
        projectsService.list(),
      ]);
      setDocuments(docs);
      setProjects(prjs);
    } catch (err) {
      showToast({
        title: 'Unable to load dashboard data',
        description: getUserFacingErrorMessage(
          err,
          'We couldn’t load your dashboard. Please try again.',
        ),
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return subscribe((event) => {
      setDocuments((prev) =>
        prev.map((doc) => applyEventToDocument(doc, event)),
      );
    });
  }, [subscribe, applyEventToDocument]);

  const totalDocs = documents.length;
  const processedCount = documents.filter(
    (d) => d.status === 'processed',
  ).length;
  const processingCount = documents.filter((d) =>
    ['uploaded', 'queued', 'processing', 'parsed'].includes(d.status),
  ).length;
  const failedCount = documents.filter((d) => d.status === 'failed').length;

  const recentDocs = [...documents]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 5);

  const activePipelineDocs = documents.filter((d) =>
    ['queued', 'processing', 'parsed'].includes(d.status),
  );

  const recentProjects = [...projects]
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
    .slice(0, 4);

  return (
    <AppShell>
      <PageHeader
        title={`Welcome back${user?.name ? `, ${user.name.split(' ')[0]}` : ''}`}
        description="See your recent files, projects, and document preparation progress."
        actions={
          <>
            <Link href="/documents">
              <Button variant="outline">View Library</Button>
            </Link>
            <Button
              variant="primary"
              leftIcon={<UploadCloud className="h-4 w-4" />}
              onClick={() => setUploadModalOpen(true)}
            >
              Quick Upload
            </Button>
          </>
        }
      />

      {!loading && (totalDocs === 0 || projects.length === 0) && <section className="mb-6 rounded-xl border border-[#8B6CFF]/30 bg-[#8B6CFF]/[0.06] p-5" aria-label="Getting started"><h2 className="text-sm font-semibold text-[#F5F5FA]">Get started with Memoraq</h2><ol className="mt-3 grid gap-3 text-xs text-[#C4C9D6] sm:grid-cols-3"><li><span className="font-semibold text-[#B8A8FF]">1. Upload</span><p className="mt-1">Add supported files to your Document Library.</p></li><li><span className="font-semibold text-[#B8A8FF]">2. Organize</span><p className="mt-1">Create a project and link the documents you want to use together.</p></li><li><span className="font-semibold text-[#B8A8FF]">3. Ask</span><p className="mt-1">Wait until processing finishes, then ask questions in project chat.</p></li></ol><div className="mt-4 flex flex-wrap gap-2"><Button variant="primary" size="sm" onClick={() => setUploadModalOpen(true)}>Upload documents</Button><Link href="/projects"><Button variant="secondary" size="sm">Open projects</Button></Link></div></section>}

      {/* Stats Grid */}
      <section
        aria-label="Document statistics"
        className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total Documents"
          value={totalDocs}
          loading={loading}
          icon={<FileText className="h-4 w-4 text-[#8B6CFF]" />}
          accentClass="bg-[#8B6CFF]/15 border-[#8B6CFF]/25"
        />
        <StatCard
          label="Processed"
          value={processedCount}
          loading={loading}
          icon={<CheckCircle2 className="h-4 w-4 text-[#34D399]" />}
          accentClass="bg-[#34D399]/15 border-[#34D399]/25"
        />
        <StatCard
          label="Processing"
          value={processingCount}
          loading={loading}
          icon={<Loader2 className="h-4 w-4 text-[#FBBF24]" />}
          accentClass="bg-[#FBBF24]/15 border-[#FBBF24]/25"
        />
        <StatCard
          label="Failed"
          value={failedCount}
          loading={loading}
          icon={<AlertCircle className="h-4 w-4 text-[#FB7185]" />}
          accentClass="bg-[#FB7185]/15 border-[#FB7185]/25"
        />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Recent Documents */}
        <section className="xl:col-span-2 rounded-xl border border-[#2B3142] bg-[#1B2030] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#F5F5FA]">
                Recent Documents
              </h2>
              <p className="text-xs text-[#9299AB]">
                Latest uploads across your workspace
              </p>
            </div>
            <Link
              href="/documents"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#8B6CFF] hover:text-[#A68EFF]"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : recentDocs.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="No documents yet"
              description="Upload PDFs, Word docs, spreadsheets, or Markdown files to start building your knowledge base."
              action={
                <Button
                  variant="primary"
                  onClick={() => setUploadModalOpen(true)}
                >
                  Upload your first document
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-[#2B3142]">
              {recentDocs.map((doc) => (
                <li key={doc.id}>
                  <Link
                    href={`/documents/${doc.id}`}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-[#22283A]/50 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2B3142] bg-[#22283A] text-xs font-semibold text-[#8B6CFF]">
                        {getFileTypeLabel(doc.mimeType, doc.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#F5F5FA]">
                          {doc.name}
                        </p>
                        <p className="text-xs text-[#9299AB]">
                          {formatFileSize(doc.size)} ·{' '}
                          {formatRelativeTime(doc.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusIndicator
                        status={doc.status}
                        stage={doc.progress.processingStage}
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Right column: Processing Activity & Recent Projects */}
        <div className="space-y-6">
          {/* Processing Activity */}
          <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#8B6CFF]" />
                  <h2 className="text-base font-semibold text-[#F5F5FA]">
                    Preparing Documents
                </h2>
              </div>
              <span className="text-xs text-[#9299AB]">
                {activePipelineDocs.length} active
              </span>
            </div>

            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : activePipelineDocs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#2B3142] bg-[#141824]/60 p-4 text-center">
                <p className="text-xs text-[#9299AB]">
                  All documents are ready to use.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {activePipelineDocs.map((doc) => {
                  const isParsing = doc.progress.processingStage === 'parsing';
                  const hasChunks = doc.progress.totalChunks > 0;
                  const pct = hasChunks
                    ? Math.round(
                        (doc.progress.processedChunks /
                          doc.progress.totalChunks) *
                          100,
                      )
                    : 15;

                  return (
                    <li
                      key={doc.id}
                      className="rounded-xl border border-[#2B3142] bg-[#141824] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/documents/${doc.id}`}
                          className="truncate text-xs font-medium text-[#F5F5FA] hover:text-[#8B6CFF]"
                        >
                          {doc.name}
                        </Link>
                        <span className="shrink-0 text-[11px] font-medium text-[#B4A0FF]">
                          {getStageLabel(doc.progress.processingStage)}
                        </span>
                      </div>
                      <div className="mt-2">
                        <ProgressBar
                          value={pct}
                          indeterminate={isParsing || doc.status === 'queued'}
                          size="sm"
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#9299AB]">
                        {doc.progress.processingStage === 'embedding' &&
                        hasChunks
                          ? `${Math.round((doc.progress.processedChunks / doc.progress.totalChunks) * 100)}% ready for search`
                          : isParsing
                            ? 'Reading and organizing your file…'
                            : 'Waiting to start…'}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Recent Projects */}
          <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-[#8B6CFF]" />
                <h2 className="text-base font-semibold text-[#F5F5FA]">
                  Recent Projects
                </h2>
              </div>
              <Link
                href="/projects"
                className="text-xs font-medium text-[#8B6CFF] hover:text-[#A68EFF]"
              >
                Manage
              </Link>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : recentProjects.length === 0 ? (
              <p className="text-xs text-[#9299AB]">
                No projects created yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {recentProjects.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/projects/${project.id}`}
                      className="flex items-center justify-between rounded-xl border border-[#2B3142] bg-[#141824] px-3.5 py-2.5 hover:border-[#8B6CFF]/50 transition-colors"
                    >
                      <span className="truncate text-sm font-medium text-[#F5F5FA]">
                        {project.name}
                      </span>
                      <span className="shrink-0 text-xs text-[#9299AB]">
                        {project.documentIds.length} docs
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <Modal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title="Quick Upload"
        description="Upload documents to your library so they can be searched in project chat."
        size="lg"
      >
        <FileUploadZone
          onUploadComplete={() => {
            void loadData();
          }}
        />
      </Modal>
    </AppShell>
  );
}

function StatCard({
  label,
  value,
  loading,
  icon,
  accentClass,
}: {
  label: string;
  value: number;
  loading: boolean;
  icon: React.ReactNode;
  accentClass: string;
}) {
  return (
    <div className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#9299AB]">{label}</span>
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg border ${accentClass}`}
        >
          {icon}
        </div>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-16" />
      ) : (
        <p className="mt-2 text-2xl font-semibold tracking-tight text-[#F5F5FA] tabular-nums">
          {value}
        </p>
      )}
    </div>
  );
}
