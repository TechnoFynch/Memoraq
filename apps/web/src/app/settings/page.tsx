'use client';

import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { env } from '@/lib/env';
import { formatDate } from '@/lib/format';
import { MOCK_DEMO_USER } from '@/lib/mock-data';
import { authService } from '@/services/auth.service';
import { LogOut, Moon, Shield, User as UserIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

export default function SettingsPage() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const { showToast } = useToast();

  const activeUser = user ?? (env.useMockApi ? MOCK_DEMO_USER : null);
  const [displayName, setDisplayName] = useState(activeUser?.name ?? '');
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authService.updateProfile(displayName);
      await refreshUser();
      setSaving(false);
      showToast({
        title: 'Profile updated',
        description: 'Your account preferences have been saved.',
        variant: 'success',
      });
    } catch {
      setSaving(false);
      showToast({ title: 'Unable to update profile', description: 'Please try again.', variant: 'error' });
    }
  };

  const handleLogout = () => {
    logout();
    showToast({
      title: 'Signed out',
      variant: 'info',
    });
    router.push('/login');
  };

  return (
    <AppShell>
      <PageHeader
        title="Settings"
        description="Manage your Memoraq profile, account security, and workspace preferences."
      />

      <div className="max-w-3xl space-y-6">
        {/* Profile Information */}
        <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <UserIcon className="h-4 w-4 text-[#8B6CFF]" />
            <h2 className="text-base font-semibold text-[#F5F5FA]">
              Profile Information
            </h2>
          </div>

          <form
            onSubmit={handleSaveProfile}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
              <Input
                label="Email address"
                value={activeUser?.email ?? ''}
                disabled
                hint="Managed by workspace authentication"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-[#9299AB]">
                {activeUser
                  ? `Member since ${formatDate(activeUser.createdAt)}`
                  : 'Not signed in'}
              </span>
              <Button type="submit" variant="primary" loading={saving}>
                Save Changes
              </Button>
            </div>
          </form>
        </section>

        {/* Account Settings */}
        <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[#8B6CFF]" />
            <h2 className="text-base font-semibold text-[#F5F5FA]">
              Account & Authentication
            </h2>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-[#2B3142] bg-[#141824] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-[#F5F5FA]">
                JWT Session Authentication
              </p>
              <p className="text-xs text-[#9299AB]">
                Role: {activeUser?.role ?? 'Workspace Member'}
              </p>
            </div>
            <Badge variant="success">Active</Badge>
          </div>
        </section>

        {/* Theme Preference Placeholder */}
        <section className="rounded-xl border border-[#2B3142] bg-[#1B2030] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2B3142] bg-[#22283A] text-[#8B6CFF]">
                <Moon className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#F5F5FA]">
                  Appearance
                </h2>
                <p className="text-xs text-[#9299AB]">
                  Memoraq Dark is active across your workspace. Light mode
                  coming soon.
                </p>
              </div>
            </div>
            <Badge variant="accent">Dark Theme</Badge>
          </div>
        </section>

        {/* Logout */}
        <section className="rounded-xl border border-[#FB7185]/30 bg-[#1B2030] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#F5F5FA]">
                Sign Out
              </h2>
              <p className="text-xs text-[#9299AB]">
                Clear your local JWT session and return to the login screen.
              </p>
            </div>
            <Button
              variant="danger"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={handleLogout}
            >
              Log out
            </Button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
