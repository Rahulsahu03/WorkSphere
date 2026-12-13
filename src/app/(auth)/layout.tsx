import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white">
              W
            </div>
            <span className="text-xl font-bold text-slate-900">WorkSphere</span>
          </Link>
          <Badge tone="neutral" className="mt-2">
            Assessment 01 · Mock Frontend Authentication
          </Badge>
        </div>

        {children}
      </div>
    </div>
  );
}
