'use client';

import { AppShell } from '@/components/layout/AppShell';
import { FileUploadZone } from '@/components/documents/FileUploadZone';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useDocumentRealtime } from '@/contexts/DocumentRealtimeContext';
import { useToast } from '@/contexts/ToastContext';
import { formatFileSize, getFileTypeLabel } from '@/lib/format';
import { documentsService } from '@/services/documents.service';
import { projectsService } from '@/services/projects.service';
import { DocumentItem, ProjectItem } from '@/types';
import { ArrowLeft, ChevronRight, FileText, Link2, MessageSquare, Plus, Search, Unlink, Upload } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

type PanelName = 'library' | 'status' | 'chat';

function documentProgress(doc: DocumentItem) {
  const { status, progress } = doc;
  if (status === 'processed' || progress.processingStage === 'completed') {
    return { value: 100, label: 'Available for AI chat', indeterminate: false, variant: 'success' as const };
  }
  if (status === 'failed') {
    return { value: 100, label: doc.errorMessage || 'Processing failed', indeterminate: false, variant: 'error' as const };
  }
  if (status === 'uploaded' || status === 'queued') {
    return { value: 0, label: status === 'uploaded' ? 'Waiting to be queued' : 'Waiting in processing queue', indeterminate: false, variant: 'accent' as const };
  }
  if (progress.processingStage === 'embedding') {
    const total = progress.totalChunks;
    const value = total > 0 ? Math.round((progress.processedChunks / total) * 100) : 0;
    return { value, label: `${value}% — Indexing ${progress.processedChunks} of ${total} chunks`, indeterminate: total === 0, variant: 'accent' as const };
  }
  if (progress.processingStage === 'chunking') {
    return { value: 70, label: '70% — Splitting and indexing text', indeterminate: false, variant: 'accent' as const };
  }
  if (progress.processingStage === 'parsing' || status === 'processing') {
    return { value: 15, label: 'Reading and extracting document text', indeterminate: true, variant: 'accent' as const };
  }
  return { value: 0, label: 'Preparing document', indeterminate: false, variant: 'accent' as const };
}

export default function ProjectDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();
  const { subscribe, applyEventToDocument } = useDocumentRealtime();
  const [project, setProject] = useState<ProjectItem | null>(null);
  const [allDocs, setAllDocs] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [selectedToAdd, setSelectedToAdd] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<PanelName, boolean>>({ library: false, status: false, chat: false });

  const loadData = useCallback(async () => {
    if (!params.id) return;
    setLoading(true);
    try {
      const [prj, docs] = await Promise.all([projectsService.getById(params.id), documentsService.listAll()]);
      setProject(prj);
      setAllDocs(docs);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => subscribe((event) => setAllDocs((prev) => prev.map((doc) => applyEventToDocument(doc, event)))), [subscribe, applyEventToDocument]);

  const projectDocs = project ? allDocs.filter((doc) => project.documentIds.includes(doc.id)) : [];
  const availableLibraryDocs = project ? allDocs.filter((doc) => !project.documentIds.includes(doc.id) && doc.name.toLowerCase().includes(librarySearch.trim().toLowerCase())) : [];
  const hasActiveProjectDocuments = projectDocs.some(
    (doc) => doc.status !== 'processed' && doc.status !== 'failed',
  );

  useEffect(() => {
    if (!hasActiveProjectDocuments) return;

    let refreshInProgress = false;
    let disposed = false;
    const refreshStatuses = async () => {
      if (refreshInProgress) return;
      refreshInProgress = true;
      try {
        const documents = await documentsService.listAll();
        if (disposed) return;
        const latestById = new Map(documents.map((doc) => [doc.id, doc]));
        setAllDocs((current) =>
          current.map((doc) => latestById.get(doc.id) ?? doc),
        );
      } catch {
        // Keep the last known statuses and retry on the next polling interval.
      } finally {
        refreshInProgress = false;
      }
    };

    const intervalId = window.setInterval(() => void refreshStatuses(), 3000);
    return () => {
      disposed = true;
      window.clearInterval(intervalId);
    };
  }, [hasActiveProjectDocuments]);

  const handleAddDocuments = async () => {
    if (!project || selectedToAdd.size === 0) return;
    setSaving(true);
    try {
      const ids = Array.from(selectedToAdd);
      const updated = await projectsService.addDocuments(project.id, ids);
      if (updated) setProject(updated);
      setSelectedToAdd(new Set());
      setAddModalOpen(false);
      showToast({ title: `Added ${ids.length} document${ids.length > 1 ? 's' : ''}`, description: `Linked to ${project.name}.`, variant: 'success' });
    } finally { setSaving(false); }
  };

  const handleRemoveDocument = async (doc: DocumentItem) => {
    if (!project) return;
    const updated = await projectsService.removeDocument(project.id, doc.id);
    if (updated) setProject(updated);
    showToast({ title: 'Removed from project', description: `${doc.name} remains in your Document Library.`, variant: 'info' });
  };

  const handleProjectUpload = async (uploadedDocs: DocumentItem[]) => {
    if (!project || uploadedDocs.length === 0) return;
    try {
      const updated = await projectsService.addDocuments(project.id, uploadedDocs.map((doc) => doc.id));
      if (!updated) throw new Error('Could not link the uploaded files to this project.');
      setProject(updated);
      setAllDocs((current) => {
        const byId = new Map(current.map((doc) => [doc.id, doc]));
        for (const doc of uploadedDocs) {
          byId.set(doc.id, { ...doc, projectIds: [...new Set([...(doc.projectIds ?? []), project.id])] });
        }
        return Array.from(byId.values());
      });
      setUploadModalOpen(false);
      showToast({ title: 'Files added to project', description: `${uploadedDocs.length} uploaded file${uploadedDocs.length === 1 ? '' : 's'} linked to ${project.name}.`, variant: 'success' });
    } catch (error) {
      showToast({ title: 'Files uploaded, but not linked', description: error instanceof Error ? error.message : 'Try linking the files from the library.', variant: 'error' });
    }
  };

  if (loading) return <AppShell><div className="space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-56 w-full" /></div></AppShell>;
  if (!project) return <AppShell><EmptyState icon={<FileText className="h-6 w-6" />} title="Project not found" description="This project may have been deleted." action={<Link href="/projects"><Button variant="primary">Back to Projects</Button></Link>} /></AppShell>;

  const panelClass = 'min-w-0 overflow-hidden rounded-xl border border-[#2B3142] bg-[#151A26]';
  const togglePanel = (panel: PanelName) => setCollapsed((state) => ({ ...state, [panel]: !state[panel] }));

  return (
    <AppShell>
      <PageHeader title={project.name} description={project.description ?? 'Documents linked from your Memoraq Document Library'} breadcrumb={<Link href="/projects" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9299AB] hover:text-[#F5F5FA]"><ArrowLeft className="h-3.5 w-3.5" /><span>Back to Projects</span></Link>} actions={<Button variant="primary" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setAddModalOpen(true)}>Add Library Documents</Button>} />

      <div className={`grid min-h-[calc(100dvh-13rem)] items-stretch gap-4 ${collapsed.chat ? 'lg:grid-cols-[minmax(0,1fr)_56px]' : 'lg:grid-cols-[minmax(280px,0.36fr)_minmax(0,0.64fr)]'}`}>
        <div className="flex min-h-0 flex-col gap-4">
        <section className={`${panelClass} shrink-0`} aria-label="Document Library">
          <div className="flex h-12 items-center justify-between border-b border-[#2B3142] px-4"><h2 className={`text-sm font-semibold ${collapsed.library ? 'lg:hidden' : ''}`}>Document Library</h2><button aria-label={collapsed.library ? 'Expand document library' : 'Collapse document library'} onClick={() => togglePanel('library')} className="rounded-md p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-white"><ChevronRight className={`h-4 w-4 transition-transform ${collapsed.library ? '' : 'rotate-180'}`} /></button></div>
          {!collapsed.library && <div className="space-y-4 p-4">
            <Button variant="secondary" className="w-full" leftIcon={<Upload className="h-4 w-4" />} onClick={() => setUploadModalOpen(true)}>Upload file</Button>
            <Button variant="secondary" className="w-full" leftIcon={<Link2 className="h-4 w-4" />} onClick={() => setAddModalOpen(true)}>Link existing file</Button>
            <div><p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9299AB]">Documents · {projectDocs.length}</p>
              {projectDocs.length === 0 ? <div className="rounded-lg border border-dashed border-[#3B4359] px-3 py-6 text-center text-xs text-[#9299AB]">No files linked yet. Add documents from your library to get started.</div> : <ul className="space-y-1.5">{projectDocs.map((doc) => <li key={doc.id} className="group flex items-center gap-2 rounded-lg border border-transparent hover:border-[#2B3142] hover:bg-[#1B2030]"><Link href={`/documents/${doc.id}`} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2"><FileText className="h-4 w-4 shrink-0 text-[#8B6CFF]" /><span className="truncate text-xs font-medium">{doc.name}</span><ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-[#777F91]" /></Link><button title="Remove from project" onClick={() => void handleRemoveDocument(doc)} className="mr-2 hidden rounded p-1 text-[#9299AB] hover:text-rose-400 group-hover:block"><Unlink className="h-3.5 w-3.5" /></button></li>)}</ul>}
            </div>
          </div>}
        </section>

        <section className={`${panelClass} flex min-h-[250px] flex-1 flex-col`} aria-label="Document Status">
          <div className="flex h-12 items-center justify-between border-b border-[#2B3142] px-4"><h2 className={`text-sm font-semibold ${collapsed.status ? 'lg:hidden' : ''}`}>Document Status <span className="ml-1 text-xs font-normal text-[#9299AB]">{projectDocs.length}</span></h2><button aria-label={collapsed.status ? 'Expand document status' : 'Collapse document status'} onClick={() => togglePanel('status')} className="rounded-md p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-white"><ChevronRight className={`h-4 w-4 transition-transform ${collapsed.status ? '' : 'rotate-180'}`} /></button></div>
          {!collapsed.status && <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">{projectDocs.length === 0 ? <div className="flex min-h-52 flex-col items-center justify-center rounded-lg border border-dashed border-[#3B4359] px-5 text-center"><div className="mb-3 rounded-xl bg-[#22283A] p-3 text-[#8B6CFF]"><FileText className="h-5 w-5" /></div><h3 className="text-sm font-semibold">No documents in this project</h3><p className="mt-1.5 max-w-xs text-xs leading-5 text-[#9299AB]">Link documents from your Document Library to track their processing progress here.</p><Button className="mt-4" variant="primary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAddModalOpen(true)}>Add Library Documents</Button></div> : projectDocs.map((doc) => { const progress = documentProgress(doc); return <article key={doc.id} className="rounded-lg border border-[#2B3142] bg-[#1A1F2D] p-3"><div className="flex items-start justify-between gap-2"><Link href={`/documents/${doc.id}`} className="min-w-0 truncate text-xs font-semibold hover:text-[#A995FF]">{doc.name}</Link><StatusIndicator status={doc.status} stage={doc.progress.processingStage} /></div><ProgressBar value={progress.value} indeterminate={progress.indeterminate} variant={progress.variant} size="sm" className="mt-2.5" label={`${doc.name} processing progress`} /><p className={`mt-2 text-xs ${doc.status === 'failed' ? 'text-rose-300' : 'text-[#A6AEC0]'}`}>{progress.label}</p></article>; })}</div>}
        </section>
        </div>

        <section className={`${panelClass} flex min-h-[480px] flex-col lg:min-h-0`} aria-label="AI Chat">
          <div className="flex h-12 items-center justify-between border-b border-[#2B3142] px-4"><div className={`flex items-center gap-2 ${collapsed.chat ? 'lg:hidden' : ''}`}><MessageSquare className="h-4 w-4 text-[#8B6CFF]" /><h2 className="text-sm font-semibold">AI Chat</h2></div><button aria-label={collapsed.chat ? 'Expand AI chat' : 'Collapse AI chat'} onClick={() => togglePanel('chat')} className="rounded-md p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-white"><ChevronRight className={`h-4 w-4 transition-transform ${collapsed.chat ? '' : 'rotate-180'}`} /></button></div>
          {!collapsed.chat && <div className="flex min-h-[300px] flex-1 flex-col p-4"><div className="flex-1 space-y-3"><div className="max-w-[92%] rounded-xl rounded-tl-sm border border-[#343B4D] bg-[#1B2030] p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#A995FF]">AI assistant</p><p className="mt-1.5 text-xs leading-5 text-[#D5D8E2]">Link or upload documents, then ask questions about their contents.</p></div>{projectDocs.length > 0 && <div className="rounded-lg border border-[#2B3142] bg-[#10131B]/60 p-3 text-xs leading-5 text-[#9299AB]">{projectDocs.filter((doc) => doc.status === 'processed').length} of {projectDocs.length} linked documents are ready. AI chat will be available when chat is connected.</div>}</div><div className="mt-4 border-t border-[#2B3142] pt-3"><div className="flex gap-2"><input disabled placeholder="AI chat is not connected yet" aria-label="Ask AI something" className="min-w-0 flex-1 rounded-lg border border-[#343B4D] bg-[#10131B] px-3 py-2 text-xs text-[#9299AB] placeholder:text-[#777F91] disabled:cursor-not-allowed" /><Button variant="primary" size="sm" disabled>Send</Button></div><p className="mt-2 text-[10px] text-[#777F91]">Chat is coming soon. Your project documents are available in the viewer.</p></div></div>}
        </section>
      </div>

      <Modal open={addModalOpen} onClose={() => setAddModalOpen(false)} title="Add Documents from Library" description="Select one or more documents to associate with this project." size="lg" footer={<><Button variant="ghost" onClick={() => setAddModalOpen(false)} disabled={saving}>Cancel</Button><Button variant="primary" disabled={selectedToAdd.size === 0} loading={saving} onClick={() => void handleAddDocuments()}>Add {selectedToAdd.size > 0 ? `(${selectedToAdd.size})` : ''}</Button></>}>
        <div className="space-y-4"><Input placeholder="Filter library documents..." value={librarySearch} onChange={(e) => setLibrarySearch(e.target.value)} leftIcon={<Search className="h-4 w-4" />} />{availableLibraryDocs.length === 0 ? <p className="py-6 text-center text-sm text-[#9299AB]">No additional library documents available to add.</p> : <ul className="max-h-72 divide-y divide-[#2B3142] overflow-y-auto rounded-xl border border-[#2B3142] bg-[#141824]">{availableLibraryDocs.map((doc) => { const checked = selectedToAdd.has(doc.id); return <li key={doc.id}><label className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#1B2030]"><div className="flex min-w-0 items-center gap-3"><input type="checkbox" checked={checked} onChange={() => setSelectedToAdd((prev) => { const next = new Set(prev); if (next.has(doc.id)) next.delete(doc.id); else next.add(doc.id); return next; })} className="h-4 w-4 rounded border-[#2B3142] bg-[#10131B] accent-[#8B6CFF]" /><div className="min-w-0"><p className="truncate text-sm font-medium">{doc.name}</p><p className="text-xs text-[#9299AB]">{getFileTypeLabel(doc.mimeType, doc.name)} · {formatFileSize(doc.size)}</p></div></div><StatusIndicator status={doc.status} /></label></li>; })}</ul>}</div>
      </Modal>
      <Modal open={uploadModalOpen} onClose={() => setUploadModalOpen(false)} title="Upload files to project" description="Uploaded files will be added to your Document Library and linked to this project." size="lg">
        <FileUploadZone onUploadComplete={(uploadedDocs) => void handleProjectUpload(uploadedDocs)} />
      </Modal>
    </AppShell>
  );
}
