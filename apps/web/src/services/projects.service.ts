import { apiRequest } from '@/lib/api-client';
import { env } from '@/lib/env';
import {
  getMockDocumentsStore,
  getMockProjectsStore,
  MOCK_DEMO_USER,
  saveMockDocumentsStore,
  saveMockProjectsStore,
} from '@/lib/mock-data';
import { ProjectItem } from '@/types';

export const projectsService = {
  async list(): Promise<ProjectItem[]> {
    if (!env.useMockApi) {
      const res = await apiRequest<ProjectItem[]>('/projects', {
        method: 'GET',
      });
      return res.data ?? [];
    }
    return [...getMockProjectsStore()];
  },

  async getById(id: string): Promise<ProjectItem | null> {
    if (!env.useMockApi) {
      try {
        const res = await apiRequest<ProjectItem>(`/projects/${id}`, {
          method: 'GET',
        });
        return res.data ?? null;
      } catch {
        return null;
      }
    }
    return getMockProjectsStore().find((p) => p.id === id) ?? null;
  },

  async create(name: string, description?: string): Promise<ProjectItem> {
    if (!env.useMockApi) {
      const res = await apiRequest<ProjectItem>('/projects', {
        method: 'POST',
        body: { name, description },
      });
      if (!res.data) {
        throw new Error('Failed to create project');
      }
      return res.data;
    }

    const now = new Date().toISOString();
    const newProject: ProjectItem = {
      id: `prj_${Date.now()}`,
      userId: MOCK_DEMO_USER.id,
      name: name.trim(),
      description: description?.trim() || undefined,
      documentIds: [],
      createdAt: now,
      updatedAt: now,
    };
    saveMockProjectsStore([newProject, ...getMockProjectsStore()]);
    return newProject;
  },

  async rename(
    id: string,
    name: string,
    description?: string,
  ): Promise<ProjectItem | null> {
    if (!env.useMockApi) {
      const res = await apiRequest<ProjectItem>(`/projects/${id}`, {
        method: 'PATCH',
        body: { name, description },
      });
      return res.data ?? null;
    }

    const now = new Date().toISOString();
    let updated: ProjectItem | null = null;
    const projects = getMockProjectsStore().map((p) => {
      if (p.id !== id) {
        return p;
      }
      updated = {
        ...p,
        name: name.trim(),
        description:
          description !== undefined ? description.trim() || undefined : p.description,
        updatedAt: now,
      };
      return updated;
    });
    saveMockProjectsStore(projects);
    return updated;
  },

  async delete(id: string): Promise<void> {
    if (!env.useMockApi) {
      await apiRequest(`/projects/${id}`, { method: 'DELETE' });
      return;
    }

    const projects = getMockProjectsStore().filter((p) => p.id !== id);
    saveMockProjectsStore(projects);

    const docs = getMockDocumentsStore().map((doc) => ({
      ...doc,
      projectIds: doc.projectIds.filter((pid) => pid !== id),
    }));
    saveMockDocumentsStore(docs);
  },

  async addDocuments(
    projectId: string,
    documentIds: string[],
  ): Promise<ProjectItem | null> {
    if (!env.useMockApi) {
      const res = await apiRequest<ProjectItem>(
        `/projects/${projectId}/documents`,
        {
          method: 'POST',
          body: { documentIds },
        },
      );
      return res.data ?? null;
    }

    const now = new Date().toISOString();
    let updatedProject: ProjectItem | null = null;
    const projects = getMockProjectsStore().map((p) => {
      if (p.id !== projectId) {
        return p;
      }
      const merged = Array.from(new Set([...p.documentIds, ...documentIds]));
      updatedProject = {
        ...p,
        documentIds: merged,
        updatedAt: now,
      };
      return updatedProject;
    });
    saveMockProjectsStore(projects);

    const docSet = new Set(documentIds);
    const docs = getMockDocumentsStore().map((doc) => {
      if (!docSet.has(doc.id)) {
        return doc;
      }
      return {
        ...doc,
        projectIds: Array.from(new Set([...doc.projectIds, projectId])),
      };
    });
    saveMockDocumentsStore(docs);

    return updatedProject;
  },

  async removeDocument(
    projectId: string,
    documentId: string,
  ): Promise<ProjectItem | null> {
    if (!env.useMockApi) {
      const res = await apiRequest<ProjectItem>(
        `/projects/${projectId}/documents/${documentId}`,
        { method: 'DELETE' },
      );
      return res.data ?? null;
    }

    const now = new Date().toISOString();
    let updatedProject: ProjectItem | null = null;
    const projects = getMockProjectsStore().map((p) => {
      if (p.id !== projectId) {
        return p;
      }
      updatedProject = {
        ...p,
        documentIds: p.documentIds.filter((id) => id !== documentId),
        updatedAt: now,
      };
      return updatedProject;
    });
    saveMockProjectsStore(projects);

    const docs = getMockDocumentsStore().map((doc) => {
      if (doc.id !== documentId) {
        return doc;
      }
      return {
        ...doc,
        projectIds: doc.projectIds.filter((pid) => pid !== projectId),
      };
    });
    saveMockDocumentsStore(docs);

    return updatedProject;
  },
};
