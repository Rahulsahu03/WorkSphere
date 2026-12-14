import { Router } from 'express';
import { env } from '../../config/env';
import type { DbClient } from '../../db/client';
import { createAuthMiddleware } from '../../middleware/auth';

export function createAnalyticsRouter(db: DbClient): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);

  router.use(authenticate);

  router.get('/dashboard', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const isGlobalAdmin = actor.role === 'platform_admin';

      const [orgsRes, projectsRes, tasksRes, rulesRes, ntfRes] = await Promise.all([
        isGlobalAdmin
          ? db.query(
              `SELECT o.id, o.name, o.slug, o.plan, o.status, o.created_at,
                      (SELECT COUNT(*)::int FROM organization_memberships m WHERE m.organization_id = o.id) AS member_count,
                      (SELECT COUNT(*)::int FROM projects p WHERE p.organization_id = o.id AND p.status != 'completed') AS active_projects_count
               FROM organizations o ORDER BY o.created_at ASC`,
            )
          : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
        isGlobalAdmin
          ? db.query('SELECT id, status FROM projects')
          : db.query('SELECT id, status FROM projects WHERE organization_id = $1', [actor.organizationId]),
        isGlobalAdmin
          ? db.query('SELECT id, status, due_date, assignee_name FROM tasks')
          : db.query('SELECT id, status, due_date, assignee_name FROM tasks WHERE organization_id = $1', [
              actor.organizationId,
            ]),
        db.query(
          'SELECT id, name, trigger_event, action_type, enabled, executions_count FROM workflow_rules WHERE organization_id = $1',
          [actor.organizationId],
        ),
        db.query(
          'SELECT id, organization_id, title, message, severity, read_at, created_at FROM notifications WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 10',
          [actor.organizationId],
        ),
      ]);

      let scopedTasks = tasksRes.rows;
      if (actor.role === 'team_member') {
        const userRow = await db.query<{ full_name: string }>(
          'SELECT full_name FROM users WHERE id = $1',
          [actor.userId],
        );
        const fullName = (userRow.rows[0]?.full_name ?? '').toLowerCase();
        scopedTasks = scopedTasks.filter(
          (t) => String(t.assignee_name ?? '').toLowerCase() === fullName,
        );
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const overdueCount = scopedTasks.filter((t) => {
        if (t.status === 'done') return false;
        const due = new Date(String(t.due_date ?? ''));
        return !Number.isNaN(due.getTime()) && due.getTime() < today.getTime();
      }).length;
      const completedCount = scopedTasks.filter((t) => t.status === 'done').length;
      const inProgressCount = scopedTasks.filter(
        (t) => t.status === 'in_progress' || t.status === 'in_review',
      ).length;
      const atRiskCount = projectsRes.rows.filter((p) => p.status === 'at_risk').length;
      const activeWorkflows = rulesRes.rows.filter((w) => Boolean(w.enabled)).length;

      const metrics = buildRoleMetrics({
        role: actor.role,
        orgs: orgsRes.rows,
        projectCount: projectsRes.rows.length,
        atRiskCount,
        taskCount: scopedTasks.length,
        overdueCount,
        completedCount,
        inProgressCount,
        activeWorkflows,
      });

      res.json({
        metrics,
        organizations: orgsRes.rows.map((r) => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
          plan: r.plan,
          status: r.status,
          memberCount: Number(r.member_count ?? 0),
          activeProjectsCount: Number(r.active_projects_count ?? 0),
          createdAt: r.created_at,
        })),
        workflows: rulesRes.rows.map((w) => ({
          id: w.id,
          organizationId: actor.organizationId,
          name: w.name,
          trigger: w.trigger_event,
          action: w.action_type,
          enabled: Boolean(w.enabled),
          executionsThisWeek: Number(w.executions_count ?? 0),
        })),
        notifications: ntfRes.rows.map((n) => ({
          id: n.id,
          organizationId: n.organization_id,
          title: n.title,
          message: n.message,
          severity: n.severity,
          read: n.read_at !== null,
          timestamp: n.created_at,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Analytics endpoint: delegates to FastAPI service when reachable, with safe local SQL fallback
  router.get('/analytics', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const [projectsRes, tasksRes] = await Promise.all([
        db.query('SELECT id, code, name, status, progress FROM projects WHERE organization_id = $1', [
          actor.organizationId,
        ]),
        db.query(
          'SELECT id, project_id, status, priority, assignee_name, due_date, created_at, updated_at FROM tasks WHERE organization_id = $1',
          [actor.organizationId],
        ),
      ]);

      const payload = {
        organization_id: actor.organizationId,
        projects: projectsRes.rows,
        tasks: tasksRes.rows,
      };

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const fastApiRes = await fetch(`${env.ANALYTICS_SERVICE_URL}/api/v1/analytics/summary`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Service-Token': env.SERVICE_SHARED_SECRET,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (fastApiRes.ok) {
          const analytics = await fastApiRes.json();
          res.json({ source: 'fastapi', analytics });
          return;
        }
      } catch {
        // Graceful fallback to local computation if Python FastAPI service is not started
      }

      const totalTasks = tasksRes.rows.length;
      const doneTasks = tasksRes.rows.filter((t) => t.status === 'done').length;
      res.json({
        source: 'express_fallback',
        analytics: {
          organization_id: actor.organizationId,
          total_projects: projectsRes.rows.length,
          at_risk_projects: projectsRes.rows.filter((p) => p.status === 'at_risk').length,
          total_tasks: totalTasks,
          completed_tasks: doneTasks,
          completion_rate: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

function buildRoleMetrics(input: {
  role: string;
  orgs: Record<string, unknown>[];
  projectCount: number;
  atRiskCount: number;
  taskCount: number;
  overdueCount: number;
  completedCount: number;
  inProgressCount: number;
  activeWorkflows: number;
}) {
  switch (input.role) {
    case 'platform_admin':
      return [
        {
          id: 'tenants',
          label: 'Active Organizations',
          value: String(input.orgs.length),
          delta: 'PostgreSQL Multi-Tenant',
          trend: 'up',
        },
        {
          id: 'seats',
          label: 'Provisioned Seats',
          value: String(
            input.orgs.reduce((sum, o) => sum + Number(o.member_count ?? 0), 0),
          ),
          delta: 'Live DB count',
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
          label: 'RBAC Enforcement',
          value: 'Server-Verified',
          delta: 'JWT + Tenant Scope',
          trend: 'up',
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
          delta: 'Idempotent engine',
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
    default:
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
