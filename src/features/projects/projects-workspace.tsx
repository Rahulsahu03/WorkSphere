'use client';

import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/state-views';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { DataTable, type DataTableColumn } from '@/components/ui/table';
import { ROLE_META } from '@/config/roles';
import { useProjectsQuery } from '@/hooks/use-workspace-queries';
import { formatShortDate } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';
import type { Project, ProjectStatus } from '@/types/domain';
import { CreateProjectForm } from './create-project-form';

const STATUS_BADGE: Record<ProjectStatus, { label: string; tone: BadgeTone }> = {
  planning: { label: 'Planning', tone: 'neutral' },
  active: { label: 'Active', tone: 'brand' },
  at_risk: { label: 'At Risk', tone: 'danger' },
  completed: { label: 'Completed', tone: 'success' },
};

export function ProjectsWorkspace() {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [simulateError, setSimulateError] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const { data: projects = [], isLoading, isError, error, refetch } =
    useProjectsQuery(simulateError);

  const canCreate = user ? ROLE_META[user.role].canCreateProjects : false;

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesStatus =
        statusFilter === 'all' || project.status === statusFilter;
      const matchesQuery =
        !query ||
        project.name.toLowerCase().includes(query) ||
        project.code.toLowerCase().includes(query) ||
        project.description.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [projects, searchQuery, statusFilter]);

  const columns: DataTableColumn<Project>[] = [
    {
      key: 'project',
      header: 'Project',
      render: (project) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-indigo-700">
              {project.code}
            </span>
            <span className="font-semibold text-slate-900">{project.name}</span>
          </div>
          <p className="mt-1 line-clamp-2 max-w-md text-xs text-slate-500">
            {project.description}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (project) => {
        const badge = STATUS_BADGE[project.status];
        return <Badge tone={badge.tone}>{badge.label}</Badge>;
      },
    },
    {
      key: 'progress',
      header: 'Progress',
      render: (project) => (
        <div className="w-32">
          <div className="flex justify-between text-xs text-slate-600">
            <span>{project.progress}%</span>
            <span>
              {project.completedMilestones}/{project.milestoneCount} ms
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-indigo-600"
              style={{ width: `${project.progress}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Lead',
      render: (project) => <span className="text-sm">{project.ownerName}</span>,
    },
    {
      key: 'dueDate',
      header: 'Target Date',
      render: (project) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {formatShortDate(project.dueDate)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Projects</h1>
          <p className="mt-1 text-sm text-slate-600">
            Tenant-scoped initiatives and milestone tracking for {user?.organizationName}.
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
          {canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Project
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
            placeholder="Search projects by name, code, or scope..."
            aria-label="Search projects"
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Filter projects by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
          className="sm:w-48"
        >
          <option value="all">All Statuses</option>
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="at_risk">At Risk</option>
          <option value="completed">Completed</option>
        </Select>
      </div>

      {/* States */}
      {isLoading ? (
        <LoadingState
          title="Loading projects..."
          description="Fetching tenant-scoped project records."
        />
      ) : isError ? (
        <ErrorState
          title="Failed to load projects"
          message={
            error instanceof Error
              ? error.message
              : 'An unexpected error occurred while loading projects.'
          }
          onRetry={() => {
            setSimulateError(false);
            refetch();
          }}
        />
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          title="No matching projects found"
          description="Try clearing your search filters or create a new project to kick off delivery."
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
            ) : canCreate ? (
              <Button onClick={() => setCreateOpen(true)}>Create Project</Button>
            ) : undefined
          }
        />
      ) : (
        <DataTable
          columns={columns}
          data={filteredProjects}
          rowKey={(p) => p.id}
          caption="Projects list"
        />
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Project"
        description="Projects created here are stored in the Assessment 01 mock tenant adapter."
      >
        <CreateProjectForm onSuccess={() => setCreateOpen(false)} />
      </Dialog>
    </div>
  );
}
