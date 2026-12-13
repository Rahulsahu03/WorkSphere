import { AlertTriangle, FolderOpen, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export function LoadingState({
  title = 'Loading workspace data...',
  description = 'Fetching tenant-scoped records.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center"
    >
      <Loader2 className="h-8 w-8 animate-spin text-indigo-600" aria-hidden="true" />
      <p className="mt-3 text-sm font-semibold text-slate-900">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <FolderOpen className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 px-6 py-10 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-600">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-rose-700">{message}</p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="mt-4 border-rose-300 text-rose-700 hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}

export function UnauthorizedState({
  requiredRoleLabel,
  currentRoleLabel,
  fallbackHref,
}: {
  requiredRoleLabel: string;
  currentRoleLabel?: string;
  fallbackHref: string;
}) {
  return (
    <div
      role="alert"
      className="mx-auto my-10 max-w-lg rounded-xl border border-amber-200 bg-white p-8 text-center shadow-sm"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-lg font-semibold text-slate-900">
        Unauthorized Workspace Access
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        This section requires the <span className="font-medium text-slate-900">{requiredRoleLabel}</span> role.
        {currentRoleLabel ? (
          <>
            {' '}
            Your current session is signed in as{' '}
            <span className="font-medium text-slate-900">{currentRoleLabel}</span>.
          </>
        ) : null}
      </p>
      <p className="mt-2 text-xs text-slate-500">
        Note: Frontend route guards provide navigation safety only; authoritative permissions are enforced by backend APIs in Assessment 02+.
      </p>
      <div className="mt-6 flex items-center justify-center gap-3">
        <Link
          href={fallbackHref}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          Return to Allowed Dashboard
        </Link>
      </div>
    </div>
  );
}
