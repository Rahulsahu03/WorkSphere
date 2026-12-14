import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../../db/client';
import type { ResilientJobQueue } from '../../jobs/job-queue';
import { createAuthMiddleware, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { NotFoundError } from '../../utils/errors';

const createWorkflowSchema = z.object({
  name: z.string().trim().min(3).max(100),
  triggerEvent: z.enum(['task.created', 'task.status_changed', 'task.assigned', 'task.overdue']),
  condition: z
    .object({
      toStatus: z.enum(['todo', 'in_progress', 'in_review', 'done']).optional(),
      priorityIn: z.array(z.enum(['low', 'medium', 'high', 'urgent'])).optional(),
    })
    .optional()
    .default({}),
  actionType: z.enum(['notify_manager', 'notify_org', 'record_activity']).default('notify_manager'),
  message: z.string().trim().max(200).optional().default('Workflow alert triggered'),
});

export function createWorkflowsRouter(db: DbClient, jobQueue: ResilientJobQueue): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);

  router.use(authenticate);

  router.get('/workflows', async (req, res, next) => {
    try {
      const rules = await db.query(
        `SELECT id, organization_id, name, trigger_event, condition_json, action_type, action_config, enabled, executions_count, created_at
         FROM workflow_rules
         WHERE organization_id = $1
         ORDER BY created_at DESC`,
        [req.actor!.organizationId],
      );
      res.json({
        workflows: rules.rows.map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          name: r.name,
          trigger: `${r.trigger_event}`,
          triggerEvent: r.trigger_event,
          condition: r.condition_json,
          action: `${r.action_type}`,
          actionType: r.action_type,
          enabled: Boolean(r.enabled),
          executionsThisWeek: Number(r.executions_count ?? 0),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/workflows',
    requireRole('organization_owner', 'project_manager'),
    validateBody(createWorkflowSchema),
    async (req, res, next) => {
      try {
        const id = `WFL-${randomUUID().slice(0, 6).toUpperCase()}`;
        await db.query(
          `INSERT INTO workflow_rules (id, organization_id, name, trigger_event, condition_json, action_type, action_config, enabled, created_by_user_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)`,
          [
            id,
            req.actor!.organizationId,
            req.body.name,
            req.body.triggerEvent,
            JSON.stringify(req.body.condition ?? {}),
            req.body.actionType,
            JSON.stringify({ message: req.body.message }),
            req.actor!.userId,
          ],
        );

        res.status(201).json({
          workflow: {
            id,
            organizationId: req.actor!.organizationId,
            name: req.body.name,
            trigger: req.body.triggerEvent,
            action: req.body.actionType,
            enabled: true,
            executionsThisWeek: 0,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/workflows/:id/toggle',
    requireRole('organization_owner', 'project_manager'),
    async (req, res, next) => {
      try {
        const upd = await db.query(
          `UPDATE workflow_rules SET enabled = NOT enabled
           WHERE id = $1 AND organization_id = $2
           RETURNING id, enabled`,
          [req.params.id, req.actor!.organizationId],
        );
        if (upd.rowCount === 0) {
          throw new NotFoundError('Workflow rule not found in your organization.');
        }
        res.json({ workflow: upd.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/workflows/executions', async (req, res, next) => {
    try {
      const execs = await db.query(
        `SELECT e.id, e.workflow_rule_id, r.name AS rule_name, e.idempotency_key, e.status, e.executed_at
         FROM workflow_executions e
         JOIN workflow_rules r ON r.id = e.workflow_rule_id
         WHERE e.organization_id = $1
         ORDER BY e.executed_at DESC
         LIMIT 50`,
        [req.actor!.organizationId],
      );
      res.json({ executions: execs.rows });
    } catch (err) {
      next(err);
    }
  });

  // Background Jobs inspection & dead-letter recovery (Assessment 07)
  router.get('/jobs', requireRole('organization_owner', 'project_manager', 'platform_admin'), async (req, res, next) => {
    try {
      const jobs = await jobQueue.listJobs(req.actor!.organizationId);
      res.json({ jobs });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/jobs/:id/requeue',
    requireRole('organization_owner', 'project_manager', 'platform_admin'),
    async (req, res, next) => {
      try {
        const ok = await jobQueue.requeueDeadLetterJob(req.actor!.organizationId, req.params.id);
        if (!ok) {
          throw new NotFoundError('Dead-letter job not found in your organization.');
        }
        const summary = await jobQueue.processPendingBatch(5);
        res.json({ success: true, summary });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
