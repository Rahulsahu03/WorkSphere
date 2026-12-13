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
import { useCreateTaskMutation } from '@/hooks/use-workspace-queries';
import { createTaskSchema, type CreateTaskFormValues } from '@/lib/validation';
import { useAiAssistant } from '@/providers/ai-provider';
import { useAuth } from '@/providers/auth-provider';
import type { Project } from '@/types/domain';

export function CreateTaskForm({
  projects,
  onSuccess,
}: {
  projects: Project[];
  onSuccess: () => void;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const createTask = useCreateTaskMutation();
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
  } = useForm<CreateTaskFormValues>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      projectId: projects[0]?.id ?? '',
      title: '',
      description: '',
      priority: 'medium',
      assigneeName: user?.fullName ?? '',
      dueDate: '2026-12-30',
    },
  });

  const handleAiAssist = async () => {
    setAiError(null);
    setAiNote(null);
    setAiLoading(true);
    try {
      const suggestion = await assistForm(
        'task',
        getValues('title') || 'Engineering task',
        pathname,
      );
      setValue('description', suggestion.description, { shouldValidate: true });
      if (suggestion.recommendedPriority) {
        setValue('priority', suggestion.recommendedPriority);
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

  const onSubmit = async (values: CreateTaskFormValues) => {
    const project = projects.find((p) => p.id === values.projectId);
    try {
      await createTask.mutateAsync({
        projectName: project?.name ?? 'Workspace Project',
        input: values,
      });
      onSuccess();
    } catch {
      // Error surfaced via createTask.error alert banner
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {createTask.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {createTask.error instanceof Error
              ? createTask.error.message
              : 'Failed to create task.'}
          </span>
        </div>
      )}

      <FormField
        id="task-project"
        label="Project"
        error={errors.projectId?.message}
        required
      >
        <Select
          id="task-project"
          hasError={Boolean(errors.projectId)}
          {...register('projectId')}
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.code} — {project.name}
            </option>
          ))}
        </Select>
      </FormField>

      <FormField
        id="task-title"
        label="Task Title"
        error={errors.title?.message}
        required
      >
        <Input
          id="task-title"
          placeholder="Configure audit log retention policy"
          hasError={Boolean(errors.title)}
          {...register('title')}
        />
      </FormField>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="task-description"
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
              Suggest checklist with AI
            </Button>
          )}
        </div>
        <Textarea
          id="task-description"
          placeholder="Acceptance criteria and implementation steps..."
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <FormField
          id="task-priority"
          label="Priority"
          error={errors.priority?.message}
          required
        >
          <Select
            id="task-priority"
            hasError={Boolean(errors.priority)}
            {...register('priority')}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
        </FormField>

        <FormField
          id="task-assignee"
          label="Assignee"
          error={errors.assigneeName?.message}
          required
        >
          <Input
            id="task-assignee"
            hasError={Boolean(errors.assigneeName)}
            {...register('assigneeName')}
          />
        </FormField>

        <FormField
          id="task-due"
          label="Due Date"
          error={errors.dueDate?.message}
          required
        >
          <Input
            id="task-due"
            type="date"
            hasError={Boolean(errors.dueDate)}
            {...register('dueDate')}
          />
        </FormField>
      </div>

      <div className="flex justify-end pt-2">
        <Button type="submit" isLoading={isSubmitting || createTask.isPending}>
          Create Task
        </Button>
      </div>
    </form>
  );
}
