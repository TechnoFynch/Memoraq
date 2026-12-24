import { ApiClientError, apiRequest } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth';
import { env } from '@/lib/env';
import { getFileTypeLabel } from '@/lib/format';
import {
  getMockDocumentsStore,
  getMockProjectsStore,
  saveMockDocumentsStore,
  saveMockProjectsStore,
} from '@/lib/mock-data';
import {
  DocumentItem,
  DocumentQueryParams,
  PaginatedResult,
} from '@/types';

export const documentsService = {
  async download(id: string): Promise<Blob> {
    const response = await fetch(`${env.apiBaseUrl}/documents/${id}/download`, {
      headers: getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {},
    });
    if (!response.ok) throw new Error('Could not download this file.');
    return response.blob();
  },
  async list(
    params: DocumentQueryParams = {},
  ): Promise<PaginatedResult<DocumentItem>> {
    if (!env.useMockApi) {
      const searchParams = new URLSearchParams();
      if (params.search) searchParams.set('search', params.search);
      if (params.status && params.status !== 'all') {
        searchParams.set('status', params.status);
      }
      if (params.fileType && params.fileType !== 'all') {
        searchParams.set('fileType', params.fileType);
      }
      if (params.sortBy) searchParams.set('sortBy', params.sortBy);
      if (params.sortDir) searchParams.set('sortDir', params.sortDir);
      if (params.page) searchParams.set('page', String(params.page));
      if (params.pageSize) searchParams.set('pageSize', String(params.pageSize));

      const res = await apiRequest<PaginatedResult<DocumentItem>>(
        `/documents?${searchParams.toString()}`,
        { method: 'GET' },
      );
      if (res.data) {
        return res.data;
      }
    }

    const {
      search = '',
      status = 'all',
      fileType = 'all',
      sortBy = 'createdAt',
      sortDir = 'desc',
      page = 1,
      pageSize = 8,
    } = params;

    let filtered = [...getMockDocumentsStore()];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((doc) =>
        doc.name.toLowerCase().includes(q),
      );
    }

    if (status !== 'all') {
      filtered = filtered.filter((doc) => doc.status === status);
    }

    if (fileType !== 'all') {
      filtered = filtered.filter(
        (doc) => getFileTypeLabel(doc.mimeType, doc.name) === fileType,
      );
    }

    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortBy === 'size') {
        cmp = a.size - b.size;
      } else {
        cmp =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;

    return {
      items: filtered.slice(start, start + pageSize),
      total,
      page: safePage,
      pageSize,
      totalPages,
    };
  },

  async listAll(): Promise<DocumentItem[]> {
    if (!env.useMockApi) {
      const res = await apiRequest<PaginatedResult<DocumentItem>>(
        '/documents?pageSize=200',
        { method: 'GET' },
      );
      return res.data?.items ?? [];
    }
    return [...getMockDocumentsStore()];
  },

  async getById(id: string): Promise<DocumentItem | null> {
    if (!env.useMockApi) {
      try {
        const res = await apiRequest<DocumentItem>(`/documents/${id}`, {
          method: 'GET',
        });
        return res.data ?? null;
      } catch (error) {
        if (error instanceof ApiClientError && error.statusCode === 404) {
          return null;
        }
        throw error;
      }
    }

    return getMockDocumentsStore().find((doc) => doc.id === id) ?? null;
  },

  async delete(id: string): Promise<void> {
    if (!env.useMockApi) {
      await apiRequest(`/documents/${id}`, { method: 'DELETE' });
      return;
    }

    const docs = getMockDocumentsStore().filter((doc) => doc.id !== id);
    saveMockDocumentsStore(docs);

    const projects = getMockProjectsStore().map((prj) => ({
      ...prj,
      documentIds: prj.documentIds.filter((docId) => docId !== id),
    }));
    saveMockProjectsStore(projects);
  },

  async bulkDelete(ids: string[]): Promise<void> {
    if (!env.useMockApi) {
      await Promise.all(ids.map((id) => this.delete(id)));
      return;
    }

    const idSet = new Set(ids);
    const docs = getMockDocumentsStore().filter((doc) => !idSet.has(doc.id));
    saveMockDocumentsStore(docs);

    const projects = getMockProjectsStore().map((prj) => ({
      ...prj,
      documentIds: prj.documentIds.filter((docId) => !idSet.has(docId)),
    }));
    saveMockProjectsStore(projects);
  },

  async retry(id: string): Promise<DocumentItem | null> {
    if (!env.useMockApi) {
      const res = await apiRequest<DocumentItem>(`/documents/${id}/retry`, {
        method: 'POST',
      });
      return res.data ?? null;
    }

    const now = new Date().toISOString();
    let updatedDoc: DocumentItem | null = null;
    const docs = getMockDocumentsStore().map((doc) => {
      if (doc.id !== id) {
        return doc;
      }
      updatedDoc = {
        ...doc,
        status: 'queued',
        errorMessage: null,
        updatedAt: now,
        progress: {
          processingStage: 'pending',
          totalChunks: 0,
          processedChunks: 0,
          updatedAt: now,
        },
      };
      return updatedDoc;
    });
    saveMockDocumentsStore(docs);
    return updatedDoc;
  },

  async bulkRetry(ids: string[]): Promise<void> {
    await Promise.all(ids.map((id) => this.retry(id)));
  },
};
