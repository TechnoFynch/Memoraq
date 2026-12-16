'use client';

import { useAuth } from '@/contexts/AuthContext';
import { getAccessToken } from '@/lib/auth';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function HomePage() {
  const { isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      router.replace(getAccessToken() ? '/dashboard' : '/login');
    }
  }, [isLoading, router]);

  return <main className="min-h-screen bg-[#10131B]" aria-label="Loading" />;
}
