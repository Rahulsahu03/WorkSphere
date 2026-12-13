'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Sparkles } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { useCreateProjectMutation } from '@/hooks/use-workspace-queries';
import { createProjectSchema, type CreateProjectFormValues } from '@/lib/validation';
import { useAiAssistant } from '@/providers/ai-provider';

export function CreateProjectForm({ onSuccess }: { onSuccess: () => void }) {
  const pathname = usePathname();
  const createMutation = useCreateProjectMutation();
  const { isEnabled: aiEnabled, assistForm } = useAiAssistant();

  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateProjectFormValues>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      name: '',
      code: '',
      description: '',
      status: 'planning',
      dueDate: '2027-01-30',
      tagsText: '',
    },
  });

  const handleAiAssist = async () => {
    setAiError(null);
    setAiNote(null);
    setAiLoading(true);
    try {
      const suggestion = await assistForm(
        'project',
        getValues('name') || 'New Initiative',
        pathname,
      );
      setValue('description', suggestion.description, { shouldValidate: true });
      if (suggestion.recommendedTags?.length) {
        setValue('tagsText', suggestion.recommendedTags.join(', '));
      }
      setAiNote(suggestion.explanation);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'AI form assistance failed.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const onSubmit = async (values: CreateProjectFormValues) => {
    const tags = (values.tagsText ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      await createMutation.mutateAsync({
        name: values.name,
        code: values.code,
        description: values.description,
        status: values.status,
        dueDate: values.dueDate,
        tags,
      });
      onSuccess();
    } catch {
      // Error surfaced via createMutation.error alert banner
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {createMutation.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {createMutation.error instanceof Error
              ? createMutation.error.message
              : 'Failed to create project.'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <FormField
          id="project-name"
          label="Project Name"
          error={errors.name?.message}
          required
          className="sm:col-span-2"
        >
          <Input
            id="project-name"
            placeholder="Zero-Trust Service Mesh"
            hasError={Boolean(errors.name)}
            {...register('name')}
          />
        </FormField>

        <FormField
          id="project-code"
          label="Project Code"
          error={errors.code?.message}
          required
        >
          <Input
            id="project-code"
            placeholder="SEC-09"
            hasError={Boolean(errors.code)}
            {...register('code')}
          />
        </FormField>
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="project-description"
            className="text-sm font-medium text-slate-700"
          >
            Description <span className="text-rose-600">*</span>
          </label>
          {aiEnabled && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={aiLoading}
              onClick={handleAiAssist}
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              Draft with AI
            </Button>
          )}
        </div>
        <Textarea
          id="project-description"
          placeholder="Outline project scope, milestones, and delivery goals..."
          hasError={Boolean(errors.description)}
          {...register('description')}
        />
        {errors.description && (
          <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
            {errors.description.message}
          </p>
        )}
        {aiNote && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900">
            <Badge tone="warning">AI Suggestion</Badge>
            <span>{aiNote}</span>
          </div>
        )}
        {aiError && (
          <p role="alert" className="mt-1.5 text-xs text-amber-700">
            {aiError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id="project-status"
          label="Initial Status"
          error={errors.status?.message}
          required
        >
          <Select
            id="project-status"
            hasError={Boolean(errors.status)}
            {...register('status')}
          >
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="at_risk">At Risk</option>
            <option value="completed">Completed</option>
          </Select>
        </FormField>

        <FormField
          id="project-due"
          label="Target Due Date"
          error={errors.dueDate?.message}
          required
        >
          <Input
            id="project-due"
            type="date"
            hasError={Boolean(errors.dueDate)}
            {...register('dueDate')}
          />
        </FormField>
      </div>

      <FormField
        id="project-tags"
        label="Tags (comma-separated)"
        error={errors.tagsText?.message}
      >
        <Input
          id="project-tags"
          placeholder="Security, Platform, Q1"
          hasError={Boolean(errors.tagsText)}
          {...register('tagsText')}
        />
      </FormField>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="submit" isLoading={isSubmitting || createMutation.isPending}>
          Create Project
        </Button>
      </div>
    </form>
  );
}
