import { DocumentItem, ProjectItem, User } from '@/types';

export const MOCK_DEMO_USER: User = {
  id: 'usr_memoraq_01',
  name: 'Aarav Mehta',
  email: 'aarav@memoraq.ai',
  role: 'Workspace Owner',
  createdAt: '2026-10-12T09:15:00.000Z',
};

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

export const INITIAL_MOCK_PROJECTS: ProjectItem[] = [
  {
    id: 'prj_arch_01',
    userId: MOCK_DEMO_USER.id,
    name: 'Platform Architecture & RFCs',
    description:
      'System design specs, ingestion pipeline diagrams, and vector indexing RFCs.',
    documentIds: ['doc_01', 'doc_02', 'doc_04', 'doc_07'],
    createdAt: daysAgo(18),
    updatedAt: hoursAgo(2),
  },
  {
    id: 'prj_sec_02',
    userId: MOCK_DEMO_USER.id,
    name: 'Security & Compliance Audits',
    description:
      'SOC 2 Type II readiness reports, IAM policies, and penetration test summaries.',
    documentIds: ['doc_03', 'doc_05', 'doc_08'],
    createdAt: daysAgo(12),
    updatedAt: hoursAgo(5),
  },
  {
    id: 'prj_q4_03',
    userId: MOCK_DEMO_USER.id,
    name: 'Q4 Product Research',
    description:
      'Customer discovery transcripts, enterprise onboarding notes, and competitive benchmarks.',
    documentIds: ['doc_01', 'doc_06', 'doc_09'],
    createdAt: daysAgo(6),
    updatedAt: minsAgo(25),
  },
];

export const INITIAL_MOCK_DOCUMENTS: DocumentItem[] = [
  {
    id: 'doc_01',
    userId: MOCK_DEMO_USER.id,
    name: 'Memoraq-RAG-Pipeline-RFC-v3.pdf',
    mimeType: 'application/pdf',
    size: 4_285_120,
    storageKey: 'users/usr_memoraq_01/documents/1a2b3c.pdf',
    processedStorageKey:
      'users/usr_memoraq_01/documents/doc_01/processed.json',
    doclingTaskId: 'dl_task_9012',
    contentHash: '9e8f1c7a4d2b6e3f01a8b9c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2',
    status: 'processed',
    errorMessage: null,
    createdAt: daysAgo(3),
    updatedAt: daysAgo(3),
    processedAt: daysAgo(3),
    progress: {
      processingStage: 'completed',
      totalChunks: 48,
      processedChunks: 48,
      updatedAt: daysAgo(3),
    },
    projectIds: ['prj_arch_01', 'prj_q4_03'],
    tokenCount: 16_420,
    pageCount: 24,
    markdownPreview:
      '# Memoraq RAG Pipeline RFC v3\n\n## 1. Ingestion Overview\nUploaded documents are deduplicated via SHA-256 content hashes before storage in RustFS, parsed asynchronously with Docling, chunked by Markdown heading hierarchy, and embedded into pgvector.',
  },
  {
    id: 'doc_02',
    userId: MOCK_DEMO_USER.id,
    name: 'pgvector-HNSW-Tuning-Benchmarks.md',
    mimeType: 'text/markdown',
    size: 184_320,
    storageKey: 'users/usr_memoraq_01/documents/2b3c4d.md',
    processedStorageKey:
      'users/usr_memoraq_01/documents/doc_02/processed.json',
    doclingTaskId: 'dl_task_9044',
    contentHash: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
    status: 'processed',
    errorMessage: null,
    createdAt: daysAgo(2),
    updatedAt: daysAgo(2),
    processedAt: daysAgo(2),
    progress: {
      processingStage: 'completed',
      totalChunks: 19,
      processedChunks: 19,
      updatedAt: daysAgo(2),
    },
    projectIds: ['prj_arch_01'],
    tokenCount: 6_180,
    pageCount: 8,
    markdownPreview:
      '# pgvector HNSW Tuning Benchmarks\n\nEvaluating `m=16, ef_construction=64` vs `m=24, ef_construction=128` across 250k 768-dim `nomic-embed-text` vectors.',
  },
  {
    id: 'doc_03',
    userId: MOCK_DEMO_USER.id,
    name: 'SOC2-Type-II-Controls-Matrix.xlsx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    size: 1_940_480,
    storageKey: 'users/usr_memoraq_01/documents/3c4d5e.xlsx',
    processedStorageKey:
      'users/usr_memoraq_01/documents/doc_03/processed.json',
    doclingTaskId: 'dl_task_9088',
    contentHash: '2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c',
    status: 'processing',
    errorMessage: null,
    createdAt: minsAgo(14),
    updatedAt: minsAgo(1),
    processedAt: null,
    progress: {
      processingStage: 'embedding',
      totalChunks: 64,
      processedChunks: 42,
      updatedAt: minsAgo(1),
    },
    projectIds: ['prj_sec_02'],
    tokenCount: 21_300,
    pageCount: 14,
  },
  {
    id: 'doc_04',
    userId: MOCK_DEMO_USER.id,
    name: 'Distributed-Worker-Topology.pdf',
    mimeType: 'application/pdf',
    size: 6_710_886,
    storageKey: 'users/usr_memoraq_01/documents/4d5e6f.pdf',
    processedStorageKey: null,
    doclingTaskId: 'dl_task_9102',
    contentHash: '3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
    status: 'processing',
    errorMessage: null,
    createdAt: minsAgo(8),
    updatedAt: minsAgo(1),
    processedAt: null,
    progress: {
      processingStage: 'parsing',
      totalChunks: 0,
      processedChunks: 0,
      updatedAt: minsAgo(1),
    },
    projectIds: ['prj_arch_01'],
  },
  {
    id: 'doc_05',
    userId: MOCK_DEMO_USER.id,
    name: 'Zero-Trust-IAM-Policy-2026.docx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: 924_160,
    storageKey: 'users/usr_memoraq_01/documents/5e6f7a.docx',
    processedStorageKey:
      'users/usr_memoraq_01/documents/doc_05/processed.json',
    doclingTaskId: 'dl_task_9105',
    contentHash: '4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e',
    status: 'parsed',
    errorMessage: null,
    createdAt: minsAgo(22),
    updatedAt: minsAgo(4),
    processedAt: null,
    progress: {
      processingStage: 'chunking',
      totalChunks: 28,
      processedChunks: 0,
      updatedAt: minsAgo(4),
    },
    projectIds: ['prj_sec_02'],
    tokenCount: 9_400,
    pageCount: 11,
  },
  {
    id: 'doc_06',
    userId: MOCK_DEMO_USER.id,
    name: 'Enterprise-Customer-Discovery-Notes.pptx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    size: 5_120_000,
    storageKey: 'users/usr_memoraq_01/documents/6f7a8b.pptx',
    processedStorageKey: null,
    doclingTaskId: null,
    contentHash: '5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f',
    status: 'queued',
    errorMessage: null,
    createdAt: minsAgo(4),
    updatedAt: minsAgo(4),
    processedAt: null,
    progress: {
      processingStage: 'pending',
      totalChunks: 0,
      processedChunks: 0,
      updatedAt: minsAgo(4),
    },
    projectIds: ['prj_q4_03'],
  },
  {
    id: 'doc_07',
    userId: MOCK_DEMO_USER.id,
    name: 'Legacy-Scanned-Contracts-Batch4.pdf',
    mimeType: 'application/pdf',
    size: 8_912_896,
    storageKey: 'users/usr_memoraq_01/documents/7a8b9c.pdf',
    processedStorageKey: null,
    doclingTaskId: 'dl_task_8991',
    contentHash: '6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a',
    status: 'failed',
    errorMessage:
      'Docling OCR timed out on page 42: corrupted embedded JBIG2 stream.',
    createdAt: hoursAgo(6),
    updatedAt: hoursAgo(5),
    processedAt: null,
    progress: {
      processingStage: 'parsing',
      totalChunks: 0,
      processedChunks: 0,
      updatedAt: hoursAgo(5),
    },
    projectIds: ['prj_arch_01'],
  },
  {
    id: 'doc_08',
    userId: MOCK_DEMO_USER.id,
    name: 'API-Gateway-Threat-Model.html',
    mimeType: 'text/html',
    size: 312_000,
    storageKey: 'users/usr_memoraq_01/documents/8b9c0d.html',
    processedStorageKey:
      'users/usr_memoraq_01/documents/doc_08/processed.json',
    doclingTaskId: 'dl_task_8950',
    contentHash: '7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b',
    status: 'processed',
    errorMessage: null,
    createdAt: daysAgo(5),
    updatedAt: daysAgo(5),
    processedAt: daysAgo(5),
    progress: {
      processingStage: 'completed',
      totalChunks: 14,
      processedChunks: 14,
      updatedAt: daysAgo(5),
    },
    projectIds: ['prj_sec_02'],
    tokenCount: 4_850,
    pageCount: 6,
    markdownPreview:
      '# API Gateway Threat Model\n\nCovers JWT validation boundaries, rate limiting per tenant, and RustFS presigned key isolation.',
  },
  {
    id: 'doc_09',
    userId: MOCK_DEMO_USER.id,
    name: 'Q4-Pricing-Feedback-Export.csv',
    mimeType: 'text/csv',
    size: 64_512,
    storageKey: 'users/usr_memoraq_01/documents/9c0d1e.csv',
    processedStorageKey: null,
    doclingTaskId: null,
    contentHash: '8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c',
    status: 'uploaded',
    errorMessage: null,
    createdAt: minsAgo(2),
    updatedAt: minsAgo(2),
    processedAt: null,
    progress: {
      processingStage: 'pending',
      totalChunks: 0,
      processedChunks: 0,
      updatedAt: minsAgo(2),
    },
    projectIds: ['prj_q4_03'],
  },
];

const DOCS_KEY = 'memoraq_mock_documents_v1';
const PROJECTS_KEY = 'memoraq_mock_projects_v1';

let memoryDocuments: DocumentItem[] | null = null;
let memoryProjects: ProjectItem[] | null = null;

export function getMockDocumentsStore(): DocumentItem[] {
  if (typeof window === 'undefined') {
    return INITIAL_MOCK_DOCUMENTS;
  }
  if (!memoryDocuments) {
    try {
      const raw = window.localStorage.getItem(DOCS_KEY);
      memoryDocuments = raw
        ? (JSON.parse(raw) as DocumentItem[])
        : structuredClone(INITIAL_MOCK_DOCUMENTS);
    } catch {
      memoryDocuments = structuredClone(INITIAL_MOCK_DOCUMENTS);
    }
  }
  return memoryDocuments;
}

export function saveMockDocumentsStore(docs: DocumentItem[]): void {
  memoryDocuments = docs;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(DOCS_KEY, JSON.stringify(docs));
  }
}

export function getMockProjectsStore(): ProjectItem[] {
  if (typeof window === 'undefined') {
    return INITIAL_MOCK_PROJECTS;
  }
  if (!memoryProjects) {
    try {
      const raw = window.localStorage.getItem(PROJECTS_KEY);
      memoryProjects = raw
        ? (JSON.parse(raw) as ProjectItem[])
        : structuredClone(INITIAL_MOCK_PROJECTS);
    } catch {
      memoryProjects = structuredClone(INITIAL_MOCK_PROJECTS);
    }
  }
  return memoryProjects;
}

export function saveMockProjectsStore(projects: ProjectItem[]): void {
  memoryProjects = projects;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  }
}
