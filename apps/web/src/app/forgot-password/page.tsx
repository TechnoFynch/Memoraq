'use client';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { authService } from '@/services/auth.service';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { Mail, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSending(true);
    try {
      await authService.requestPasswordReset(email.trim());
      setMessage('If an account exists for that email, a reset link has been sent. Check your inbox.');
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, 'Unable to request a reset link right now.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#10131B] px-4 py-12">
      <section className="w-full max-w-md space-y-6 rounded-2xl border border-[#2B3142] bg-[#1B2030] p-6 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B6CFF] to-[#6344E8] text-white"><Sparkles className="h-6 w-6" /></div>
          <h1 className="text-2xl font-semibold text-[#F5F5FA]">Reset your password</h1>
          <p className="mt-2 text-sm text-[#9299AB]">Enter your account email and we’ll send a reset link.</p>
        </div>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <Input label="Email address" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} error={error} leftIcon={<Mail className="h-4 w-4" />} required />
          {message && <p className="text-sm text-[#34D399]" role="status">{message}</p>}
          <Button type="submit" variant="primary" size="lg" loading={sending} className="w-full">Send reset link</Button>
        </form>
        <p className="text-center text-sm text-[#9299AB]"><Link href="/login" className="font-medium text-[#8B6CFF] hover:text-[#A68EFF]">Back to sign in</Link></p>
      </section>
    </main>
  );
}
