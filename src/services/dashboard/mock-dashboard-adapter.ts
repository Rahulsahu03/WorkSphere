import {
  SEED_NOTIFICATIONS,
  SEED_ORGANIZATIONS,
  SEED_WORKFLOW_RULES,
} from '@/services/mock/seed-data';
import { projectService } from '@/services/projects/mock-project-adapter';
import { taskService } from '@/services/tasks/mock-task-adapter';
import type { UserRole } from '@/types/auth';
import type { DashboardMetric } from '@/types/domain';
import type { DashboardServiceAdapter, DashboardSnapshot } from './dashboard-adapter';

class MockDashboardAdapter implements DashboardServiceAdapter {
  async getDashboardSnapshot(params: {
    role: UserRole;
    organizationId: string;
    userName: string;
    simulateError?: boolean;
  }): Promise<DashboardSnapshot> {
    await new Promise((resolve) => setTimeout(resolve, 140));

    if (params.simulateError) {
      throw new Error('Dashboard metrics could not be loaded. Please try again.');
    }

    const [projects, tasks] = await Promise.all([
      projectService.listProjects({ organizationId: params.organizationId }),
      taskService.listTasks({
        organizationId: params.organizationId,
        assigneeOnly: params.role === 'team_member' ? params.userName : undefined,
      }),
    ]);

    const overdueCount = tasks.filter((t) => t.isOverdue && t.status !== 'done').length;
    const completedCount = tasks.filter((t) => t.status === 'done').length;
    const inProgressCount = tasks.filter(
      (t) => t.status === 'in_progress' || t.status === 'in_review',
    ).length;

    const workflows =
      params.organizationId === 'platform-global'
        ? SEED_WORKFLOW_RULES
        : SEED_WORKFLOW_RULES.filter((w) => w.organizationId === params.organizationId);

    const notifications =
      params.organizationId === 'platform-global'
        ? SEED_NOTIFICATIONS
        : SEED_NOTIFICATIONS.filter((n) => n.organizationId === params.organizationId);

    const metrics = buildMetricsForRole({
      role: params.role,
      projectCount: projects.length,
      atRiskCount: projects.filter((p) => p.status === 'at_risk').length,
      taskCount: tasks.length,
      overdueCount,
      completedCount,
      inProgressCount,
      activeWorkflows: workflows.filter((w) => w.enabled).length,
    });

    return {
      metrics,
      organizations: params.role === 'platform_admin' ? SEED_ORGANIZATIONS : [],
      workflows,
      notifications,
    };
  }
}

function buildMetricsForRole(input: {
  role: UserRole;
  projectCount: number;
  atRiskCount: number;
  taskCount: number;
  overdueCount: number;
  completedCount: number;
  inProgressCount: number;
  activeWorkflows: number;
}): DashboardMetric[] {
  switch (input.role) {
    case 'platform_admin':
      return [
        {
          id: 'tenants',
          label: 'Active Organizations',
          value: String(SEED_ORGANIZATIONS.length),
          delta: '+1 trial this month',
          trend: 'up',
        },
        {
          id: 'seats',
          label: 'Provisioned Seats',
          value: String(
            SEED_ORGANIZATIONS.reduce((sum, org) => sum + org.memberCount, 0),
          ),
          delta: '99.98% uptime',
          trend: 'up',
        },
        {
          id: 'platform-projects',
          label: 'Total Tenant Projects',
          value: String(input.projectCount),
          delta: `${input.atRiskCount} flagged at risk`,
          trend: input.atRiskCount > 0 ? 'down' : 'neutral',
        },
        {
          id: 'policy-checks',
          label: 'Tenant Isolation Policy',
          value: 'Enforced',
          delta: 'Mock mode boundary',
          trend: 'neutral',
        },
      ];
    case 'organization_owner':
      return [
        {
          id: 'org-projects',
          label: 'Active Organization Projects',
          value: String(input.projectCount),
          delta: `${input.atRiskCount} need attention`,
          trend: input.atRiskCount > 0 ? 'down' : 'up',
        },
        {
          id: 'org-tasks',
          label: 'Tracked Tasks',
          value: String(input.taskCount),
          delta: `${input.completedCount} completed`,
          trend: 'up',
        },
        {
          id: 'org-overdue',
          label: 'Overdue Items',
          value: String(input.overdueCount),
          delta: input.overdueCount > 0 ? 'Escalation active' : 'All on track',
          trend: input.overdueCount > 0 ? 'down' : 'up',
        },
        {
          id: 'org-workflows',
          label: 'Enabled Automations',
          value: String(input.activeWorkflows),
          delta: '41 runs this week',
          trend: 'up',
        },
      ];
    case 'project_manager':
      return [
        {
          id: 'pm-projects',
          label: 'Managed Projects',
          value: String(input.projectCount),
          delta: `${input.atRiskCount} at risk`,
          trend: input.atRiskCount > 0 ? 'down' : 'up',
        },
        {
          id: 'pm-active',
          label: 'In Progress / Review',
          value: String(input.inProgressCount),
          delta: 'Current sprint velocity',
          trend: 'up',
        },
        {
          id: 'pm-overdue',
          label: 'Overdue Deliverables',
          value: String(input.overdueCount),
          delta: input.overdueCount > 0 ? 'Review blockers' : 'Zero blockers',
          trend: input.overdueCount > 0 ? 'down' : 'up',
        },
        {
          id: 'pm-rules',
          label: 'Workflow Rules Active',
          value: String(input.activeWorkflows),
          delta: 'SLA alerts enabled',
          trend: 'neutral',
        },
      ];
    case 'team_member':
      return [
        {
          id: 'tm-assigned',
          label: 'My Assigned Tasks',
          value: String(input.taskCount),
          delta: `${input.inProgressCount} active right now`,
          trend: 'neutral',
        },
        {
          id: 'tm-done',
          label: 'Completed Tasks',
          value: String(input.completedCount),
          delta: 'This sprint',
          trend: 'up',
        },
        {
          id: 'tm-overdue',
          label: 'Overdue Assigned',
          value: String(input.overdueCount),
          delta: input.overdueCount > 0 ? 'Needs immediate focus' : 'On schedule',
          trend: input.overdueCount > 0 ? 'down' : 'up',
        },
        {
          id: 'tm-projects',
          label: 'Workspace Projects',
          value: String(input.projectCount),
          delta: 'Scoped to your org',
          trend: 'neutral',
        },
      ];
  }
}

export const dashboardService: DashboardServiceAdapter = new MockDashboardAdapter();
