'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { getDefaultRouteForRole, getRoleLabel } from '@/config/roles';
import { useAuth } from '@/providers/auth-provider';
import type { UserRole } from '@/types/auth';
import { LoadingState, UnauthorizedState } from './state-views';

export interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: ReactNode;
}

/**
 * Frontend navigation guard for Assessment 01.
 * Prevents accidental cross-role UI rendering in mock mode; NOT a replacement
 * for server-side RBAC enforcement.
 */
export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <LoadingState
          title="Verifying workspace session..."
          description="Checking your active role and organization scope."
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Sign in required</h1>
        <p className="mt-2 text-sm text-slate-600">
          This WorkSphere page is protected. Sign in with a demo role or create an account to continue.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Go to Sign In
          </Link>
          <Link
            href="/register"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    const requiredLabel = allowedRoles.map((r) => getRoleLabel(r)).join(' or ');
    return (
      <div className="p-6">
        <UnauthorizedState
          requiredRoleLabel={requiredLabel}
          currentRoleLabel={getRoleLabel(user.role)}
          fallbackHref={getDefaultRouteForRole(user.role)}
        />
      </div>
    );
  }

  return <>{children}</>;
}
