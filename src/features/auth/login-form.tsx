'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getDefaultRouteForRole, ROLE_META } from '@/config/roles';
import { loginSchema, type LoginFormValues } from '@/lib/validation';
import { useAuth } from '@/providers/auth-provider';
import type { UserRole } from '@/types/auth';

export function LoginForm() {
  const router = useRouter();
  const { login, switchDemoRole, demoAccounts } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const session = await login(values);
      router.push(getDefaultRouteForRole(session.role));
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to sign in. Please try again.',
      );
    }
  };

  const handleQuickDemoLogin = async (role: UserRole) => {
    setServerError(null);
    setSwitchingRole(role);
    try {
      const session = await switchDemoRole(role);
      router.push(getDefaultRouteForRole(session.role));
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to switch to demo role.',
      );
    } finally {
      setSwitchingRole(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Sign in to WorkSphere</CardTitle>
            <Badge tone="brand">
              {process.env.NEXT_PUBLIC_DATA_ADAPTER === 'mock' ? 'Mock Auth' : 'JWT API Auth'}
            </Badge>
          </div>
          <CardDescription>
            Sign in with your account email and password (demo password: WorkSphere#2026) or use a role quick launch below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <FormField
              id="login-email"
              label="Work Email"
              error={errors.email?.message}
              required
            >
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="owner@acme.demo"
                hasError={Boolean(errors.email)}
                {...register('email')}
              />
            </FormField>

            <FormField
              id="login-password"
              label="Password"
              error={errors.password?.message}
              hint="Any 6+ character password works with seeded demo accounts."
              required
            >
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                hasError={Boolean(errors.password)}
                {...register('password')}
              />
            </FormField>

            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Sign in
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-slate-600">
            New organization?{' '}
            <Link href="/register" className="font-medium text-indigo-600 hover:underline">
              Create a workspace account
            </Link>
          </p>
        </CardContent>
      </Card>

      {/* One-Click Demo Role Access */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <CardTitle className="text-sm">Demo Role Quick Launch</CardTitle>
          </div>
          <CardDescription className="text-xs">
            Explore all four role-specific layouts and navigation experiences. Mock mode only.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {demoAccounts.map((account) => {
            const meta = ROLE_META[account.role];
            return (
              <button
                key={account.id}
                type="button"
                disabled={switchingRole !== null}
                onClick={() => handleQuickDemoLogin(account.role)}
                className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-60"
              >
                <span className="text-xs font-semibold text-slate-900">
                  {meta.label}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  {account.email} · {account.organizationName}
                </span>
              </button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
