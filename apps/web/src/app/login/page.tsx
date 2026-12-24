'use client';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { env } from '@/lib/env';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState(env.useMockApi ? 'aarav@memoraq.ai' : '');
  const [password, setPassword] = useState(env.useMockApi ? '••••••••••••' : '');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {},
  );
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = 'Enter a valid email address';
    }
    if (!password.trim()) {
      next.password = 'Password is required';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password, rememberMe });
      showToast({
        title: 'Welcome back',
        description: 'Signed in to Memoraq.',
        variant: 'success',
      });
      router.push('/dashboard');
    } catch (err) {
      showToast({
        title: 'Sign in failed',
        description: getUserFacingErrorMessage(
          err,
          'We couldn’t sign you in. Check your email and password and try again.',
        ),
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#10131B] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B6CFF] to-[#6344E8] text-white shadow-lg">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F5F5FA]">
            Sign in to Memoraq
          </h1>
          <p className="mt-1.5 text-sm text-[#9299AB]">
            Access your document knowledge base and processing pipelines
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-[#2B3142] bg-[#1B2030] p-6 shadow-2xl space-y-4"
          noValidate
        >
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            leftIcon={<Mail className="h-4 w-4" />}
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            leftIcon={<Lock className="h-4 w-4" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="rounded p-1 text-[#9299AB] hover:text-[#F5F5FA] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
          />

          <div className="flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-2 text-[#9299AB] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-[#2B3142] bg-[#141824] accent-[#8B6CFF] cursor-pointer"
              />
              <span>Remember me</span>
            </label>

            <button
              type="button"
              onClick={() =>
                showToast({
                  title: 'Password reset',
                  description:
                    'Password reset emails are handled by your workspace administrator.',
                  variant: 'info',
                })
              }
              className="font-medium text-[#8B6CFF] hover:text-[#A68EFF] cursor-pointer"
            >
              Forgot password?
            </button>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            className="w-full"
          >
            Sign in
          </Button>
        </form>

        <p className="text-center text-sm text-[#9299AB]">
          Don&apos;t have an account?{' '}
          <Link
            href="/register"
            className="font-medium text-[#8B6CFF] hover:text-[#A68EFF]"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
