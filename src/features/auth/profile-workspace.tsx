'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Bot, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getRoleLabel } from '@/config/roles';
import { profileSchema, type ProfileFormValues } from '@/lib/validation';
import { useAiAssistant } from '@/providers/ai-provider';
import { useAuth } from '@/providers/auth-provider';

export function ProfileWorkspace() {
  const { user, updateProfile } = useAuth();
  const { isEnabled, setEnabled } = useAiAssistant();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user?.fullName ?? '',
      jobTitle: user?.jobTitle ?? '',
      emailNotifications: user?.emailNotifications ?? true,
      workflowDigest: user?.workflowDigest ?? true,
    },
  });

  useEffect(() => {
    if (user) {
      reset({
        fullName: user.fullName,
        jobTitle: user.jobTitle,
        emailNotifications: user.emailNotifications,
        workflowDigest: user.workflowDigest,
      });
    }
  }, [user, reset]);

  if (!user) return null;

  const onSubmit = async (values: ProfileFormValues) => {
    setSavedNotice(null);
    setErrorNotice(null);
    try {
      await updateProfile(values);
      setSavedNotice('Profile preferences saved to your local demo session.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Unable to save profile updates.',
      );
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">User Profile & Preferences</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your display profile, notification preferences, and optional AI workspace tools.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{user.fullName}</CardTitle>
              <CardDescription>
                {user.email} · {user.organizationName}
              </CardDescription>
            </div>
            <Badge tone="brand">{getRoleLabel(user.role)}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            {savedNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {savedNotice}
              </div>
            )}

            {errorNotice && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {errorNotice}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="profile-fullname"
                label="Full Name"
                error={errors.fullName?.message}
                required
              >
                <Input
                  id="profile-fullname"
                  hasError={Boolean(errors.fullName)}
                  {...register('fullName')}
                />
              </FormField>

              <FormField
                id="profile-title"
                label="Job Title"
                error={errors.jobTitle?.message}
                required
              >
                <Input
                  id="profile-title"
                  hasError={Boolean(errors.jobTitle)}
                  {...register('jobTitle')}
                />
              </FormField>
            </div>

            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Notification Preferences
              </p>
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  {...register('emailNotifications')}
                />
                Receive email alerts when tasks are assigned or overdue
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  {...register('workflowDigest')}
                />
                Receive weekly workflow automation digest
              </label>
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={isSubmitting}>
                Save Profile Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* AI Feature Opt-Out Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <CardTitle>AI Assistant Controls</CardTitle>
          </div>
          <CardDescription>
            AI capabilities are completely optional. Disabling AI hides assistant panels and form suggestions without affecting core workflows.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900">
              AI Assistant Status: {isEnabled ? 'Enabled' : 'Disabled'}
            </p>
            <p className="text-xs text-slate-500">
              Deterministic mock provider · No external API keys stored in browser.
            </p>
          </div>
          <Button
            variant={isEnabled ? 'outline' : 'primary'}
            onClick={() => setEnabled(!isEnabled)}
          >
            {isEnabled ? 'Disable AI Assistant' : 'Enable AI Assistant'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
