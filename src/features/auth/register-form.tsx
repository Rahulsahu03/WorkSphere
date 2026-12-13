'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { getDefaultRouteForRole } from '@/config/roles';
import { registerSchema, type RegisterFormValues } from '@/lib/validation';
import { useAuth } from '@/providers/auth-provider';

export function RegisterForm() {
  const router = useRouter();
  const { register: registerAccount } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      organizationName: '',
      role: 'organization_owner',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const session = await registerAccount({
        fullName: values.fullName,
        email: values.email,
        organizationName: values.organizationName,
        role: values.role,
        password: values.password,
      });
      router.push(getDefaultRouteForRole(session.role));
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Registration failed. Please retry.',
      );
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Create your WorkSphere account</CardTitle>
          <Badge tone="brand">Mock Registration</Badge>
        </div>
        <CardDescription>
          Provision a demo organization workspace and select your starting role.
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
            id="reg-fullname"
            label="Full Name"
            error={errors.fullName?.message}
            required
          >
            <Input
              id="reg-fullname"
              placeholder="Alex Rivera"
              hasError={Boolean(errors.fullName)}
              {...register('fullName')}
            />
          </FormField>

          <FormField
            id="reg-email"
            label="Work Email"
            error={errors.email?.message}
            required
          >
            <Input
              id="reg-email"
              type="email"
              placeholder="alex@company.com"
              hasError={Boolean(errors.email)}
              {...register('email')}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="reg-org"
              label="Organization Name"
              error={errors.organizationName?.message}
              required
            >
              <Input
                id="reg-org"
                placeholder="Vertex Dynamics"
                hasError={Boolean(errors.organizationName)}
                {...register('organizationName')}
              />
            </FormField>

            <FormField
              id="reg-role"
              label="Workspace Role"
              error={errors.role?.message}
              required
            >
              <Select
                id="reg-role"
                hasError={Boolean(errors.role)}
                {...register('role')}
              >
                <option value="organization_owner">Organization Owner</option>
                <option value="project_manager">Project Manager</option>
                <option value="team_member">Team Member</option>
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="reg-password"
              label="Password"
              error={errors.password?.message}
              required
            >
              <Input
                id="reg-password"
                type="password"
                placeholder="Minimum 8 characters"
                hasError={Boolean(errors.password)}
                {...register('password')}
              />
            </FormField>

            <FormField
              id="reg-confirm"
              label="Confirm Password"
              error={errors.confirmPassword?.message}
              required
            >
              <Input
                id="reg-confirm"
                type="password"
                placeholder="Repeat password"
                hasError={Boolean(errors.confirmPassword)}
                {...register('confirmPassword')}
              />
            </FormField>
          </div>

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Create workspace account
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-indigo-600 hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
