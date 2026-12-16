'use client';

import { Sidebar } from '@/components/layout/Sidebar';
import { ReactNode } from 'react';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#10131B] text-[#F5F5FA]">
      <Sidebar />
      <main className="lg:pl-16">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
