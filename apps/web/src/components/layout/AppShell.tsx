'use client';

import { Sidebar } from '@/components/layout/Sidebar';
import { useAuth } from '@/contexts/AuthContext';
import { getAccessToken } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';

export function AppShell({ children }: { children: ReactNode }) {
  const { isLoading } = useAuth();
  const router = useRouter();
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    const authenticated = Boolean(getAccessToken());
    setHasToken(authenticated);
    if (!authenticated) router.replace('/login');
  }, [router]);

  if (isLoading || !hasToken) {
    return <main className="min-h-screen bg-[#10131B]" aria-label="Loading" />;
  }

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
