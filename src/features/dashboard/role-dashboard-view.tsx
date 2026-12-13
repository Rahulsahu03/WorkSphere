'use client';

import { Bot, Building2, CheckCircle2, FolderKanban, ShieldCheck, Workflow } from 'lucide-react';
import Link from 'next/link';
import { ErrorState, LoadingState } from '@/components/common/state-views';
import { MetricCards } from '@/components/dashboard/metric-cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/ui/table';
import { ROLE_META } from '@/config/roles';
import {
  useDashboardQuery,
  useProjectsQuery,
  useTasksQuery,
} from '@/hooks/use-workspace-queries';
import { formatShortDate } from '@/lib/utils';
import { useAiAssistant } from '@/providers/ai-provider';
import { useAuth } from '@/providers/auth-provider';
import type { Organization, UserRole } from '@/types/auth';

export function RoleDashboardView({ role }: { role: UserRole }) {
  const { user } = useAuth();
  const { isEnabled: aiEnabled, setOpen: setAiOpen, sendMessage } = useAiAssistant();
  const roleMeta = ROLE_META[role];

  const dashboardQuery = useDashboardQuery();
  const projectsQuery = useProjectsQuery();
  const tasksQuery = useTasksQuery({ assigneeOnly: role === 'team_member' });

  if (dashboardQuery.isLoading) {
    return (
      <LoadingState
        title={`Loading ${roleMeta.label} dashboard...`}
        description="Preparing role-specific metrics and workspace records."
      />
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <ErrorState
        title="Dashboard unavailable"
        message={
          dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : 'Failed to load dashboard data.'
        }
        onRetry={() => dashboardQuery.refetch()}
      />
    );
  }

  const snapshot = dashboardQuery.data;
  const projects = projectsQuery.data ?? [];
  const tasks = tasksQuery.data ?? [];

  const orgColumns: DataTableColumn<Organization>[] = [
    {
      key: 'name',
      header: 'Organization',
      render: (org) => (
        <div>
          <p className="font-semibold text-slate-900">{org.name}</p>
          <p className="text-xs text-slate-500">Slug: {org.slug}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (org) => (
        <Badge tone="brand" className="capitalize">
          {org.plan}
        </Badge>
      ),
    },
    {
      key: 'members',
      header: 'Members',
      render: (org) => <span>{org.memberCount}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (org) => (
        <Badge tone={org.status === 'active' ? 'success' : 'warning'} className="capitalize">
          {org.status}
        </Badge>
      ),
    },
  ];

  const handleAskSummary = async () => {
    setAiOpen(true);
    await sendMessage('Summarize active project health and overdue risks', roleMeta.defaultRoute);
  };

  return (
    <div className="space-y-6">
      {/* Page Intro */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back, {user?.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{roleMeta.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {aiEnabled && (
            <Button variant="outline" onClick={handleAskSummary}>
              <Bot className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Summarize with AI
            </Button>
          )}
          {role !== 'platform_admin' && (
            <Link
              href={`${roleMeta.defaultRoute}/projects`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
              View Projects
            </Link>
          )}
        </div>
      </div>

      {/* Role Metrics */}
      <MetricCards metrics={snapshot.metrics} />

      {/* Role-Specific Primary Panels */}
      {role === 'platform_admin' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Tenant Organizations Directory
              </h2>
              <Link
                href="/platform-admin/tenants"
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Manage tenants
              </Link>
            </div>
            <DataTable
              columns={orgColumns}
              data={snapshot.organizations}
              rowKey={(org) => org.id}
              caption="Platform tenant organizations"
            />
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <CardTitle>Platform Governance Status</CardTitle>
              </div>
              <CardDescription>
                Assessment 01 frontend security boundaries
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-600">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-medium text-slate-900">Tenant Isolation Mode</p>
                <p className="mt-1 text-xs">
                  Organization owners, managers, and members are scoped strictly to their organization ID in mock adapters and AI retrieval.
                </p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Mock Frontend Notice: Server-side RBAC, JWT rotation, and PostgreSQL tenant constraints are implemented in Assessments 02–04.
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Active Projects Snapshot */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Active Projects</CardTitle>
                  <CardDescription>
                    {projects.length} projects scoped to {user?.organizationName}
                  </CardDescription>
                </div>
                <Link
                  href={`${roleMeta.defaultRoute}/projects`}
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  View all
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {projects.slice(0, 3).map((project) => (
                <div
                  key={project.id}
                  className="rounded-lg border border-slate-200 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">{project.name}</span>
                    <Badge
                      tone={
                        project.status === 'at_risk'
                          ? 'danger'
                          : project.status === 'completed'
                            ? 'success'
                            : 'brand'
                      }
                    >
                      {project.status.replace('_', ' ')}
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {project.completedMilestones}/{project.milestoneCount} milestones
                    </span>
                    <span>Due {formatShortDate(project.dueDate)}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Priority Tasks or Workflow Rules */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>
                    {role === 'team_member' ? 'My Priority Tasks' : 'Recent Tasks & Automations'}
                  </CardTitle>
                  <CardDescription>
                    {tasks.length} tracked tasks · {snapshot.workflows.length} workflow rules
                  </CardDescription>
                </div>
                <Link
                  href={`${roleMeta.defaultRoute}/tasks`}
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  Open task board
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {tasks.slice(0, 3).map((task) => (
                <div
                  key={task.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{task.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {task.id} · Assignee: {task.assigneeName}
                    </p>
                  </div>
                  <Badge tone={task.isOverdue && task.status !== 'done' ? 'danger' : 'info'}>
                    {task.isOverdue && task.status !== 'done'
                      ? 'Overdue'
                      : task.status.replace('_', ' ')}
                  </Badge>
                </div>
              ))}

              {role === 'project_manager' && snapshot.workflows[0] && (
                <div className="flex items-center justify-between rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Workflow className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    <span className="font-medium text-slate-800">
                      {snapshot.workflows[0].name}
                    </span>
                  </div>
                  <Badge tone="success">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Active
                  </Badge>
                </div>
              )}

              {role === 'organization_owner' && (
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-slate-600" aria-hidden="true" />
                    <span className="font-medium text-slate-800">
                      Organization Governance & Teams
                    </span>
                  </div>
                  <Link
                    href="/organization/team"
                    className="font-medium text-indigo-600 hover:underline"
                  >
                    Manage team
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
