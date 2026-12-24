'use client';

import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { Dropdown } from '@/components/ui/Dropdown';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/contexts/ToastContext';
import { formatRelativeTime } from '@/lib/format';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { projectsService } from '@/services/projects.service';
import { ProjectItem } from '@/types';
import {
  Edit3,
  FileText,
  FolderKanban,
  MoreVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';

export default function ProjectsPage() {
  const { showToast } = useToast();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ProjectItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [formError, setFormError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const data = await projectsService.list();
      setProjects(data);
    } catch (err) {
      showToast({
        title: 'Failed to load projects',
        description: getUserFacingErrorMessage(
          err,
          'We couldn’t load your projects. Please try again.',
        ),
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const openCreateModal = () => {
    setNameInput('');
    setDescInput('');
    setFormError(undefined);
    setCreateOpen(true);
  };

  const openRenameModal = (project: ProjectItem) => {
    setNameInput(project.name);
    setDescInput(project.description ?? '');
    setFormError(undefined);
    setRenameTarget(project);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (nameInput.trim().length < 2) {
      setFormError('Project name must be at least 2 characters');
      return;
    }

    setSubmitting(true);
    try {
      const created = await projectsService.create(nameInput, descInput);
      setProjects((prev) => [created, ...prev]);
      setCreateOpen(false);
      showToast({
        title: 'Project created',
        description: created.name,
        variant: 'success',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!renameTarget) {
      return;
    }
    if (nameInput.trim().length < 2) {
      setFormError('Project name must be at least 2 characters');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await projectsService.rename(
        renameTarget.id,
        nameInput,
        descInput,
      );
      if (updated) {
        setProjects((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p)),
        );
      }
      setRenameTarget(null);
      showToast({
        title: 'Project updated',
        variant: 'success',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setSubmitting(true);
    try {
      await projectsService.delete(deleteTarget.id);
      setProjects((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      showToast({
        title: 'Project deleted',
        description: `${deleteTarget.name} was removed. Library documents were preserved.`,
        variant: 'success',
      });
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="Projects"
        description="Group library documents into focused collections. A document can belong to multiple projects."
        actions={
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            New Project
          </Button>
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="No projects yet"
          description="Create a project to organize related documents from your library."
          action={
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateModal}
            >
              Create your first project
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <article
              key={project.id}
              className="flex flex-col justify-between rounded-xl border border-[#2B3142] bg-[#1B2030] p-5 transition-colors hover:border-[#8B6CFF]/50"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/projects/${project.id}`}
                    className="flex items-center gap-2.5 min-w-0 group"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2B3142] bg-[#22283A] text-[#8B6CFF]">
                      <FolderKanban className="h-4 w-4" />
                    </div>
                    <h2 className="truncate text-base font-semibold text-[#F5F5FA] group-hover:text-[#8B6CFF] transition-colors">
                      {project.name}
                    </h2>
                  </Link>
                  <Dropdown
                    trigger={
                      <button
                        type="button"
                        aria-label={`Actions for ${project.name}`}
                        className="rounded-lg p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-[#F5F5FA] cursor-pointer"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                    }
                    items={[
                      {
                        id: 'rename',
                        label: 'Rename',
                        icon: <Edit3 className="h-3.5 w-3.5" />,
                        onClick: () => openRenameModal(project),
                      },
                      {
                        id: 'delete',
                        label: 'Delete',
                        icon: <Trash2 className="h-3.5 w-3.5" />,
                        danger: true,
                        onClick: () => setDeleteTarget(project),
                      },
                    ]}
                  />
                </div>

                {project.description && (
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#9299AB]">
                    {project.description}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#2B3142] pt-3 text-xs text-[#9299AB]">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-[#8B6CFF]" />
                  {project.documentIds.length} document
                  {project.documentIds.length === 1 ? '' : 's'}
                </span>
                <span>Updated {formatRelativeTime(project.updatedAt)}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Project"
        description="Organize documents from your library into a shared workspace."
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-project-form"
              variant="primary"
              loading={submitting}
            >
              Create Project
            </Button>
          </>
        }
      >
        <form
          id="create-project-form"
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-4"
        >
          <Input
            label="Project name"
            placeholder="e.g. Q4 Compliance Review"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            error={formError}
          />
          <Textarea
            label="Description (optional)"
            placeholder="What documents belong in this project?"
            value={descInput}
            onChange={(e) => setDescInput(e.target.value)}
          />
        </form>
      </Modal>

      {/* Rename Project Modal */}
      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Edit Project"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setRenameTarget(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="rename-project-form"
              variant="primary"
              loading={submitting}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <form
          id="rename-project-form"
          onSubmit={(e) => void handleRename(e)}
          className="space-y-4"
        >
          <Input
            label="Project name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            error={formError}
          />
          <Textarea
            label="Description (optional)"
            value={descInput}
            onChange={(e) => setDescInput(e.target.value)}
          />
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete project?"
        description={`"${deleteTarget?.name}" will be deleted. Documents inside this project will remain safely in your Document Library.`}
        confirmLabel="Delete Project"
        loading={submitting}
      />
    </AppShell>
  );
}
