'use client';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { authService } from '@/services/auth.service';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { CheckCircle2, Mail, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';

export default function VerifyEmailPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'loading' | 'verified' | 'invalid' | 'ready'>('loading');
  const [message, setMessage] = useState('Checking your verification link…');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setEmail(params.get('email') ?? '');
    const token = params.get('token');
    if (!token) {
      setStatus('ready');
      setMessage('Open the link from your email, or request another verification link.');
      return;
    }
    void authService.verifyEmail(token).then(() => {
      setStatus('verified');
      setMessage('Your email is verified. You can sign in now.');
    }).catch((error: unknown) => {
      setStatus('invalid');
      setMessage(getUserFacingErrorMessage(error, 'This verification link is invalid or expired.'));
    });
  }, []);

  const resend = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    try {
      await authService.resendVerification(email.trim());
      setMessage('If the account needs verification, a new link has been sent. Check your inbox.');
      setStatus('ready');
    } catch (error) {
      setMessage(getUserFacingErrorMessage(error, 'Unable to send a verification link right now.'));
      setStatus('ready');
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#10131B] px-4 py-12">
      <section className="w-full max-w-md space-y-6 rounded-2xl border border-[#2B3142] bg-[#1B2030] p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B6CFF] to-[#6344E8] text-white">
          {status === 'verified' ? <CheckCircle2 className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5FA]">Verify your email</h1>
          <p className="mt-2 text-sm text-[#9299AB]" role="status">{message}</p>
        </div>
        {(status === 'ready' || status === 'invalid') && (
          <form onSubmit={(event) => void resend(event)} className="space-y-4 text-left">
            <Input label="Email address" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} leftIcon={<Mail className="h-4 w-4" />} required />
            <Button type="submit" variant="primary" size="lg" loading={sending} className="w-full">Resend verification email</Button>
          </form>
        )}
        {status === 'verified' && <Link href="/login" className="inline-flex text-sm font-medium text-[#8B6CFF] hover:text-[#A68EFF]">Go to sign in</Link>}
        {status === 'loading' && <span className="sr-only">Please wait</span>}
      </section>
    </main>
  );
}
