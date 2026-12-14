'use client';

import {
  Bell,
  Bot,
  Building2,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  User,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { APP_CONFIG } from '@/config/app';
import { ROLE_NAVIGATION, type NavIconName } from '@/config/navigation';
import { getDefaultRouteForRole, ROLE_META } from '@/config/roles';
import { AiAssistantDrawer } from '@/features/ai-assistant/ai-assistant-drawer';
import { cn } from '@/lib/utils';
import { useAiAssistant } from '@/providers/ai-provider';
import { useAuth } from '@/providers/auth-provider';
import { SEED_NOTIFICATIONS } from '@/services/mock/seed-data';
import type { UserRole } from '@/types/auth';

const ICON_MAP: Record<NavIconName, typeof LayoutDashboard> = {
  layout: LayoutDashboard,
  building: Building2,
  folder: FolderKanban,
  'check-square': CheckSquare,
  users: Users,
  workflow: Workflow,
  shield: Shield,
  user: User,
};

export interface DashboardShellProps {
  role: UserRole;
  children: ReactNode;
}

export function DashboardShell({ role, children }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, switchDemoRole } = useAuth();
  const { isEnabled: aiEnabled, setEnabled: setAiEnabled, isOpen: aiOpen, setOpen: setAiOpen } =
    useAiAssistant();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen && !notificationsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, notificationsOpen]);

  const navConfig = ROLE_NAVIGATION[role];
  const roleMeta = ROLE_META[role];
  const notifications = user
    ? SEED_NOTIFICATIONS.filter(
        (n) =>
          user.organizationId === 'platform-global' ||
          n.organizationId === user.organizationId,
      )
    : [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleRoleSwitch = async (nextRole: UserRole) => {
    await switchDemoRole(nextRole);
    router.push(getDefaultRouteForRole(nextRole));
  };

  const handleSignOut = async () => {
    await logout();
    router.push('/login');
  };

  const renderSidebar = (variant: 'desktop' | 'mobile') => {
    const switcherId = `demo-role-switcher-${variant}`;
    return (
      <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-100">
        <div>
          {/* Brand */}
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <Link href={roleMeta.defaultRoute} className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 font-bold text-white">
                W
              </div>
              <div>
                <span className="block text-sm font-semibold tracking-tight text-white">
                  WorkSphere
                </span>
                <span className="block text-[11px] text-slate-400">
                  {navConfig.accentLabel}
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Workspace Context */}
          <div className="border-b border-slate-800 px-5 py-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">
              Workspace
            </p>
            <p className="mt-0.5 truncate text-sm font-medium text-white">
              {user?.organizationName ?? navConfig.workspaceTitle}
            </p>
          </div>

          {/* Role Navigation Links */}
          <nav aria-label={`${roleMeta.label} navigation`} className="space-y-1 px-3 py-4">
            {navConfig.items.map((item) => {
              const Icon = ICON_MAP[item.icon];
              const isActive =
                pathname === item.href ||
                (item.href !== roleMeta.defaultRoute && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400',
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Demo Role Switcher & Footer */}
        <div className="space-y-3 border-t border-slate-800 p-4">
          <div>
            <label
              htmlFor={switcherId}
              className="block text-[11px] font-medium uppercase tracking-wide text-slate-400"
            >
              Demo Role Switcher
            </label>
            <select
              id={switcherId}
              value={user?.role ?? role}
              onChange={(e) => handleRoleSwitch(e.target.value as UserRole)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="platform_admin">Platform Administrator</option>
              <option value="organization_owner">Organization Owner</option>
              <option value="project_manager">Project Manager</option>
              <option value="team_member">Team Member</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{renderSidebar('desktop')}</aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[85vw]">{renderSidebar('mobile')}</aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  {navConfig.workspaceTitle}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    roleMeta.badgeColor,
                  )}
                >
                  {roleMeta.label}
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                {APP_CONFIG.dataAdapterMode === 'api' ? 'Live Full-Stack API' : 'Mock Frontend Mode'} · Tenant: {user?.organizationName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* AI Toggle / Trigger */}
            {aiEnabled ? (
              <Button
                variant={aiOpen ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setAiOpen(!aiOpen)}
                aria-label="Toggle AI Assistant"
              >
                <Bot className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">AI Assistant</span>
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAiEnabled(true)}
                aria-label="Enable AI Assistant"
              >
                <Bot className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span className="hidden sm:inline text-slate-500">Enable AI</span>
              </Button>
            )}

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div
                  role="region"
                  aria-label="Workspace notifications"
                  className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-lg sm:w-80"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Notifications
                    </span>
                    <Badge tone="neutral">{notifications.length}</Badge>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">
                      No notifications for this organization.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {notifications.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs"
                        >
                          <p className="font-medium text-slate-900">{item.title}</p>
                          <p className="mt-0.5 text-slate-600">{item.message}</p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {item.timestamp}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* User Profile Link */}
            <Link
              href={`${roleMeta.defaultRoute}/profile`}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                {user?.avatarInitials ?? 'WS'}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-xs font-medium text-slate-900">
                  {user?.fullName}
                </span>
                <span className="block text-[11px] text-slate-500">
                  {user?.jobTitle}
                </span>
              </span>
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Slide-over AI Assistant */}
      <AiAssistantDrawer />
    </div>
  );
}
