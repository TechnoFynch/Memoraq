'use client';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { getAccessToken } from '@/lib/auth';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { useToast } from '@/contexts/ToastContext';
import {
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const hasMinLength = password.length >= 8;
  const hasNumber = /\d/.test(password);
  const passwordsMatch =
    password.length > 0 && password === confirmPassword;

  const validate = () => {
    const next: typeof errors = {};
    if (name.trim().length < 3) {
      next.name = 'Name must be at least 3 characters';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = 'Enter a valid email address';
    }
    if (!hasMinLength) next.password = 'Password must be at least 8 characters';
    else if (password.length > 72) next.password = 'Password must be 72 characters or fewer';
    else if (!hasNumber) next.password = 'Password must contain at least one number';
    if (!passwordsMatch) {
      next.confirmPassword = 'Passwords do not match';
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
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });
      const hasAccessToken = Boolean(getAccessToken());
      showToast({
        title: 'Account created',
        description: hasAccessToken
          ? 'Welcome to Memoraq.'
          : 'Check your email for a verification link.',
        variant: 'success',
      });
      router.push(
        hasAccessToken
          ? '/dashboard'
          : `/verify-email?email=${encodeURIComponent(email.trim())}`,
      );
    } catch (err) {
      showToast({
        title: 'Registration failed',
        description: getUserFacingErrorMessage(
          err,
          'We couldn’t create your account. Please try again.',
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
            Create your Memoraq account
          </h1>
          <p className="mt-1.5 text-sm text-[#9299AB]">
            Start organizing and indexing your documents with AI
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-[#2B3142] bg-[#1B2030] p-6 shadow-2xl space-y-4"
          noValidate
        >
          <Input
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Aarav Mehta"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
            leftIcon={<UserIcon className="h-4 w-4" />}
          />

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
            maxLength={72}
            autoComplete="new-password"
            placeholder="Create a strong password"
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

          <Input
            label="Confirm password"
            type={showConfirm ? 'text' : 'password'}
            maxLength={72}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            leftIcon={<Lock className="h-4 w-4" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={
                  showConfirm ? 'Hide confirm password' : 'Show confirm password'
                }
                className="rounded p-1 text-[#9299AB] hover:text-[#F5F5FA] cursor-pointer"
              >
                {showConfirm ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
          />

          <div className="rounded-xl border border-[#2B3142] bg-[#141824] p-3 space-y-1.5 text-xs">
            <ValidationRow ok={hasMinLength} label="At least 8 characters" />
            <ValidationRow ok={hasNumber} label="Contains a number" />
            <ValidationRow ok={passwordsMatch} label="Passwords match" />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            className="w-full"
          >
            Create account
          </Button>
        </form>

        <p className="text-center text-sm text-[#9299AB]">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-medium text-[#8B6CFF] hover:text-[#A68EFF]"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

function ValidationRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div
      className={`flex items-center gap-2 ${
        ok ? 'text-[#34D399]' : 'text-[#9299AB]'
      }`}
    >
      {ok ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <Circle className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>{label}</span>
    </div>
  );
}
