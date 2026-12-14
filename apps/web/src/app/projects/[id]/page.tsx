'use client';

import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useDocumentRealtime } from '@/contexts/DocumentRealtimeContext';
import { useToast } from '@/contexts/ToastContext';
import {
  formatDate,
  formatFileSize,
  getFileTypeLabel,
} from '@/lib/format';
import { documentsService } from '@/services/documents.service';
import { projectsService } from '@/services/projects.service';
import { DocumentItem, ProjectItem } from '@/types';
import {
  ArrowLeft,
  FileText,
  FolderKanban,
  Plus,
  Search,
  Unlink,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

export default function ProjectDetailsPage() {
  const params = useParams<{ id: string }>();
  const { showToast } = useToast();
  const { subscribe, applyEventToDocument } = useDocumentRealtime();

  const [project, setProject] = useState<ProjectItem | null>(null);
  const [allDocs, setAllDocs] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [selectedToAdd, setSelectedToAdd] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!params.id) {
      return;
    }
    setLoading(true);
    try {
      const [prj, docs] = await Promise.all([
        projectsService.getById(params.id),
        documentsService.listAll(),
      ]);
      setProject(prj);
      setAllDocs(docs);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return subscribe((event) => {
      setAllDocs((prev) =>
        prev.map((doc) => applyEventToDocument(doc, event)),
      );
    });
  }, [subscribe, applyEventToDocument]);

  const projectDocs = project
    ? allDocs.filter((doc) => project.documentIds.includes(doc.id))
    : [];

  const availableLibraryDocs = project
    ? allDocs.filter(
        (doc) =>
          !project.documentIds.includes(doc.id) &&
          doc.name.toLowerCase().includes(librarySearch.trim().toLowerCase()),
      )
    : [];

  const handleAddDocuments = async () => {
    if (!project || selectedToAdd.size === 0) {
      return;
    }
    setSaving(true);
    try {
      const ids = Array.from(selectedToAdd);
      const updated = await projectsService.addDocuments(project.id, ids);
      if (updated) {
        setProject(updated);
      }
      setSelectedToAdd(new Set());
      setAddModalOpen(false);
      showToast({
        title: `Added ${ids.length} document${ids.length > 1 ? 's' : ''}`,
        description: `Linked to ${project.name}.`,
        variant: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDocument = async (doc: DocumentItem) => {
    if (!project) {
      return;
    }
    const updated = await projectsService.removeDocument(project.id, doc.id);
    if (updated) {
      setProject(updated);
    }
    showToast({
      title: 'Removed from project',
      description: `${doc.name} remains in your Document Library.`,
      variant: 'info',
    });
  };

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </AppShell>
    );
  }

  if (!project) {
    return (
      <AppShell>
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="Project not found"
          description="This project may have been deleted."
          action={
            <Link href="/projects">
              <Button variant="primary">Back to Projects</Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title={project.name}
        description={
          project.description ??
          'Documents linked from your Memoraq Document Library'
        }
        breadcrumb={
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9299AB] hover:text-[#F5F5FA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Projects</span>
          </Link>
        }
        actions={
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setLibrarySearch('');
              setSelectedToAdd(new Set());
              setAddModalOpen(true);
            }}
          >
            Add Library Documents
          </Button>
        }
      />

      {projectDocs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No documents in this project"
          description="Link existing documents from your Document Library. A document can belong to multiple projects."
          action={
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setAddModalOpen(true)}
            >
              Add Library Documents
            </Button>
          }
        />
      ) : (
        <div className="rounded-xl border border-[#2B3142] bg-[#1B2030] overflow-hidden">
          <ul className="divide-y divide-[#2B3142]">
            {projectDocs.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-[#22283A]/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2B3142] bg-[#22283A] text-[#8B6CFF]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/documents/${doc.id}`}
                      className="block truncate text-sm font-medium text-[#F5F5FA] hover:text-[#8B6CFF]"
                    >
                      {doc.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9299AB]">
                      <Badge variant="default">
                        {getFileTypeLabel(doc.mimeType, doc.name)}
                      </Badge>
                      <span>{formatFileSize(doc.size)}</span>
                      <span>·</span>
                      <span>{formatDate(doc.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <StatusIndicator
                    status={doc.status}
                    stage={doc.progress.processingStage}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleRemoveDocument(doc)}
                    leftIcon={<Unlink className="h-3.5 w-3.5" />}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Add Library Documents Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Documents from Library"
        description="Select one or more documents to associate with this project."
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setAddModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={selectedToAdd.size === 0}
              loading={saving}
              onClick={() => void handleAddDocuments()}
            >
              Add {selectedToAdd.size > 0 ? `(${selectedToAdd.size})` : ''}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            placeholder="Filter library documents..."
            value={librarySearch}
            onChange={(e) => setLibrarySearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />

          {availableLibraryDocs.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#9299AB]">
              No additional library documents available to add.
            </p>
          ) : (
            <ul className="max-h-72 divide-y divide-[#2B3142] overflow-y-auto rounded-xl border border-[#2B3142] bg-[#141824]">
              {availableLibraryDocs.map((doc) => {
                const checked = selectedToAdd.has(doc.id);
                return (
                  <li key={doc.id}>
                    <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#1B2030] cursor-pointer">
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSelectedToAdd((prev) => {
                              const next = new Set(prev);
                              if (next.has(doc.id)) {
                                next.delete(doc.id);
                              } else {
                                next.add(doc.id);
                              }
                              return next;
                            });
                          }}
                          className="h-4 w-4 rounded border-[#2B3142] bg-[#10131B] accent-[#8B6CFF]"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#F5F5FA]">
                            {doc.name}
                          </p>
                          <p className="text-xs text-[#9299AB]">
                            {getFileTypeLabel(doc.mimeType, doc.name)} ·{' '}
                            {formatFileSize(doc.size)}
                          </p>
                        </div>
                      </div>
                      <StatusIndicator status={doc.status} />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Modal>
    </AppShell>
  );
}
