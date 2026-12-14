'use client';

import { AlertTriangle, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/state-views';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { DataTable, type DataTableColumn } from '@/components/ui/table';
import { ROLE_META } from '@/config/roles';
import {
  useProjectsQuery,
  useTasksQuery,
  useUpdateTaskStatusMutation,
} from '@/hooks/use-workspace-queries';
import { formatShortDate } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';
import type { TaskItem, TaskPriority, TaskStatus } from '@/types/domain';
import { CreateTaskForm } from './create-task-form';
import { TaskDetailDialog } from './task-detail-dialog';

const PRIORITY_BADGE: Record<TaskPriority, { label: string; tone: BadgeTone }> = {
  low: { label: 'Low', tone: 'neutral' },
  medium: { label: 'Medium', tone: 'info' },
  high: { label: 'High', tone: 'warning' },
  urgent: { label: 'Urgent', tone: 'danger' },
};

export function TasksWorkspace({ assigneeOnly }: { assigneeOnly?: boolean }) {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [simulateError, setSimulateError] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  const {
    data: tasks = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useTasksQuery({ assigneeOnly, simulateError });
  const { data: projects = [] } = useProjectsQuery(false);
  const updateStatusMutation = useUpdateTaskStatusMutation();

  const canCreate = user ? ROLE_META[user.role].canCreateTasks : false;

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesStatus = statusFilter === 'all' || task.status === statusFilter;
      const matchesQuery =
        !query ||
        task.title.toLowerCase().includes(query) ||
        task.id.toLowerCase().includes(query) ||
        task.projectName.toLowerCase().includes(query) ||
        task.assigneeName.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [tasks, searchQuery, statusFilter]);

  const columns: DataTableColumn<TaskItem>[] = [
    {
      key: 'title',
      header: 'Task',
      render: (task) => (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-slate-500">
              {task.id}
            </span>
            <span className="font-semibold text-slate-900">{task.title}</span>
            {task.isOverdue && task.status !== 'done' && (
              <Badge tone="danger">Overdue</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">{task.projectName}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (task) => {
        const badge = PRIORITY_BADGE[task.priority];
        return <Badge tone={badge.tone}>{badge.label}</Badge>;
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (task) => (
          <Select
            aria-label={`Update status for ${task.title}`}
            value={task.status}
            disabled={updateStatusMutation.isPending}
            onChange={async (e) => {
              setConflictNotice(null);
              try {
                await updateStatusMutation.mutateAsync({
                  taskId: task.id,
                  status: e.target.value as TaskStatus,
                  version: task.version,
                });
              } catch (err) {
                setConflictNotice(
                  err instanceof Error
                    ? err.message
                    : 'Task update conflicted with another concurrent change.',
                );
              }
            }}
            className="h-8 w-36 text-xs"
          >
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="in_review">In Review</option>
          <option value="done">Done</option>
        </Select>
      ),
    },
    {
      key: 'assignee',
      header: 'Assignee',
      render: (task) => <span className="text-sm">{task.assigneeName}</span>,
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      render: (task) => (
        <div className="flex items-center gap-3">
          <span className="whitespace-nowrap text-xs text-slate-600">
            {formatShortDate(task.dueDate)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedTask(task)}
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            Details
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {assigneeOnly ? 'My Tasks' : 'Tasks'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track priorities, due dates, and execution progress across {user?.organizationName}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-500">
            <input
              type="checkbox"
              checked={simulateError}
              onChange={(e) => setSimulateError(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
            />
            Simulate error state
          </label>
          {canCreate && projects.length > 0 && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Task
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks by ID, title, project, or assignee..."
            aria-label="Search tasks"
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Filter tasks by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
          className="sm:w-48"
        >
          <option value="all">All Statuses</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="in_review">In Review</option>
          <option value="done">Done</option>
        </Select>
      </div>

      {conflictNotice && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{conflictNotice}</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setConflictNotice(null);
              refetch();
            }}
          >
            Reload Latest Tasks
          </Button>
        </div>
      )}

      {/* States */}
      {isLoading ? (
        <LoadingState
          title="Loading tasks..."
          description="Fetching authorized task assignments."
        />
      ) : isError ? (
        <ErrorState
          title="Failed to load tasks"
          message={
            error instanceof Error
              ? error.message
              : 'An unexpected error occurred while loading tasks.'
          }
          onRetry={() => {
            setSimulateError(false);
            refetch();
          }}
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          title="No tasks match your filter"
          description="Reset your search filters or create a new task to get started."
          action={
            searchQuery || statusFilter !== 'all' ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Clear Filters
              </Button>
            ) : canCreate && projects.length > 0 ? (
              <Button onClick={() => setCreateOpen(true)}>Create Task</Button>
            ) : undefined
          }
        />
      ) : (
        <DataTable
          columns={columns}
          data={filteredTasks}
          rowKey={(t) => t.id}
          caption="Tasks list"
        />
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Task"
        description="Assign work within your organization workspace."
      >
        <CreateTaskForm
          projects={projects}
          onSuccess={() => setCreateOpen(false)}
        />
      </Dialog>

      <TaskDetailDialog
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
}
