'use client';

import { Tooltip } from '@/components/ui/Tooltip';
import { useAuth } from '@/contexts/AuthContext';
import { useDocumentRealtime } from '@/contexts/DocumentRealtimeContext';
import {
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/documents', label: 'Documents', icon: FileText },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { isConnected } = useDocumentRealtime();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    router.push('/login');
  };

  const initials =
    user?.name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'MQ';

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#2B3142] bg-[#141824] px-4 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#8B6CFF] to-[#6344E8] text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-[#F5F5FA]">
            Memoraq
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <span
            title={isConnected ? 'Realtime connected' : 'Offline'}
            className={`h-2 w-2 rounded-full ${
              isConnected ? 'bg-[#34D399]' : 'bg-[#9299AB]/40'
            }`}
          />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg p-2 text-[#9299AB] hover:bg-[#1B2030] hover:text-[#F5F5FA] cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 max-w-[80vw] flex-col justify-between border-r border-[#2B3142] bg-[#141824] p-4">
            <div>
              <div className="mb-6 flex items-center justify-between">
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#8B6CFF] to-[#6344E8] text-white">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <span className="text-base font-semibold text-[#F5F5FA]">
                    Memoraq
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-[#9299AB] hover:bg-[#1B2030] hover:text-[#F5F5FA] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1" aria-label="Mobile Navigation">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#8B6CFF]/15 text-[#F5F5FA] border border-[#8B6CFF]/30'
                          : 'text-[#9299AB] hover:bg-[#1B2030] hover:text-[#F5F5FA]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${active ? 'text-[#8B6CFF]' : ''}`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="border-t border-[#2B3142] pt-4 space-y-3">
              <div className="flex items-center gap-2.5 px-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#22283A] border border-[#2B3142] text-xs font-semibold text-[#F5F5FA]">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#F5F5FA]">
                    {user?.name ?? 'Guest User'}
                  </p>
                  <p className="truncate text-[11px] text-[#9299AB]">
                    {user?.email ?? 'Sign in'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#FB7185] hover:bg-[#FB7185]/10 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Log out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Collapsed Icon-Only Sidebar */}
      <aside
        aria-label="Primary Sidebar"
        className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-16 lg:flex-col lg:items-center lg:justify-between border-r border-[#2B3142] bg-[#141824] py-4"
      >
        <div className="flex flex-col items-center gap-6">
          <Tooltip content="Memoraq" side="right">
            <Link
              href="/dashboard"
              aria-label="Memoraq Home"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B6CFF] to-[#6344E8] text-white shadow-md transition-transform hover:scale-105"
            >
              <Sparkles className="h-5 w-5" />
            </Link>
          </Tooltip>

          <nav className="flex flex-col items-center gap-2" aria-label="Main Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Tooltip key={item.href} content={item.label} side="right">
                  <Link
                    href={item.href}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                      active
                        ? 'bg-[#8B6CFF]/15 text-[#8B6CFF] border border-[#8B6CFF]/30'
                        : 'text-[#9299AB] hover:bg-[#1B2030] hover:text-[#F5F5FA]'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-3 h-5 w-1 rounded-r-full bg-[#8B6CFF]"
                      />
                    )}
                    <Icon className="h-5 w-5" />
                  </Link>
                </Tooltip>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3">
          <Tooltip
            content={isConnected ? 'Live updates active' : 'Live updates offline'}
            side="right"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1B2030] border border-[#2B3142]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isConnected ? 'bg-[#34D399]' : 'bg-[#9299AB]/40'
                }`}
              />
            </div>
          </Tooltip>

          <Tooltip content={user ? `${user.name} · Settings` : 'Account'} side="right">
            <Link
              href="/settings"
              aria-label="User profile"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B3142] bg-[#22283A] text-xs font-semibold text-[#F5F5FA] hover:border-[#8B6CFF]/60 transition-colors"
            >
              {initials}
            </Link>
          </Tooltip>

          <Tooltip content="Log out" side="right">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Log out"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#9299AB] hover:bg-[#FB7185]/15 hover:text-[#FB7185] transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      </aside>
    </>
  );
}
