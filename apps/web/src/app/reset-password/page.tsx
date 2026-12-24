'use client';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { authService } from '@/services/auth.service';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { Lock, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') ?? '');
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!token) {
      setError('This reset link is missing or invalid. Request another link.');
      return;
    }
    if (password.length < 8 || password.length > 72 || !/\d/.test(password)) {
      setError('Use 8 to 72 characters and include a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      await authService.resetPassword(token, password, confirmPassword);
      setComplete(true);
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, 'This reset link may have expired. Request another link.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#10131B] px-4 py-12">
      <section className="w-full max-w-md space-y-6 rounded-2xl border border-[#2B3142] bg-[#1B2030] p-6 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B6CFF] to-[#6344E8] text-white"><Sparkles className="h-6 w-6" /></div>
          <h1 className="text-2xl font-semibold text-[#F5F5FA]">Choose a new password</h1>
          <p className="mt-2 text-sm text-[#9299AB]">Use at least 8 characters and include a number.</p>
        </div>
        {complete ? (
          <div className="space-y-4 text-center" role="status">
            <p className="text-sm text-[#34D399]">Your password has been updated.</p>
            <Link href="/login" className="inline-flex text-sm font-medium text-[#8B6CFF] hover:text-[#A68EFF]">Sign in</Link>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <Input label="New password" type="password" maxLength={72} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} leftIcon={<Lock className="h-4 w-4" />} required />
            <Input label="Confirm new password" type="password" maxLength={72} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} error={error} leftIcon={<Lock className="h-4 w-4" />} required />
            <Button type="submit" variant="primary" size="lg" loading={saving} className="w-full">Update password</Button>
          </form>
        )}
      </section>
    </main>
  );
}
