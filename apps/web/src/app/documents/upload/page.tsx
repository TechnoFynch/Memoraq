'use client';

import { FileUploadZone } from '@/components/documents/FileUploadZone';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useDocumentRealtime } from '@/contexts/DocumentRealtimeContext';
import { formatFileSize, formatRelativeTime } from '@/lib/format';
import { documentsService } from '@/services/documents.service';
import { DocumentItem } from '@/types';
import { ArrowLeft, ArrowRight, FileText } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

export default function DocumentUploadPage() {
  const { subscribe, applyEventToDocument } = useDocumentRealtime();
  const [recentDocs, setRecentDocs] = useState<DocumentItem[]>([]);

  const refreshRecent = useCallback(async () => {
    const res = await documentsService.list({
      sortBy: 'createdAt',
      sortDir: 'desc',
      page: 1,
      pageSize: 6,
    });
    setRecentDocs(res.items);
  }, []);

  useEffect(() => {
    void refreshRecent();
  }, [refreshRecent]);

  useEffect(() => {
    return subscribe((event) => {
      setRecentDocs((prev) =>
        prev.map((doc) => applyEventToDocument(doc, event)),
      );
    });
  }, [subscribe, applyEventToDocument]);

  return (
    <AppShell>
      <PageHeader
        title="Upload Documents"
        description="Files are hashed for deduplication, stored in S3/RustFS, parsed via Docling, and indexed into pgvector."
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
          <Link href="/documents">
            <Button
              variant="secondary"
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Open Library
            </Button>
          </Link>
        }
      />

      <div className="space-y-8">
        <FileUploadZone
          onUploadComplete={() => {
            void refreshRecent();
          }}
        />

        <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#F5F5FA]">
                Recent Library Activity
              </h2>
              <p className="text-xs text-[#9299AB]">
                Live status updates for newly uploaded documents
              </p>
            </div>
          </div>

          <ul className="divide-y divide-[#2B3142]">
            {recentDocs.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2B3142] bg-[#22283A] text-[#8B6CFF]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/documents/${doc.id}`}
                      className="block truncate text-sm font-medium text-[#F5F5FA] hover:text-[#8B6CFF]"
                    >
                      {doc.name}
                    </Link>
                    <p className="text-xs text-[#9299AB]">
                      {formatFileSize(doc.size)} ·{' '}
                      {formatRelativeTime(doc.createdAt)}
                    </p>
                  </div>
                </div>
                <StatusIndicator
                  status={doc.status}
                  stage={doc.progress.processingStage}
                />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
