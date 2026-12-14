import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../../db/client';
import { createAuthMiddleware, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { ActivityService } from '../../services/activity.service';
import { AuditService } from '../../services/audit.service';
import { ConflictError, NotFoundError } from '../../utils/errors';
import { ServerAiService } from './ai.service';

const aiChatSchema = z.object({
  prompt: z.string().trim().min(1).max(1500),
  stream: z.boolean().optional().default(false),
  simulateFailure: z.boolean().optional().default(false),
});

const aiFormAssistSchema = z.object({
  formType: z.enum(['project', 'task']),
  titleHint: z.string().trim().max(120).default(''),
  simulateFailure: z.boolean().optional().default(false),
});

const createProposalSchema = z.object({
  actionType: z.enum(['create_task_proposal', 'mark_task_done_proposal']),
  idempotencyKey: z.string().trim().min(4).max(120),
  payload: z.object({
    projectId: z.string().optional(),
    taskId: z.string().optional(),
    title: z.string().trim().min(3).max(100).optional(),
    description: z.string().trim().min(8).max(500).optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  }),
});

export function createAiRouter(
  db: DbClient,
  metricsCounter: { requests: number; aiRequests: number },
): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);
  const aiService = new ServerAiService(db);
  const auditService = new AuditService(db);
  const activityService = new ActivityService(db);

  router.use(authenticate);

  router.post('/ai/chat', validateBody(aiChatSchema), async (req, res, next) => {
    metricsCounter.aiRequests += 1;
    try {
      const actor = req.actor!;
      const userRes = await db.query<{ full_name: string }>(
        'SELECT full_name FROM users WHERE id = $1',
        [actor.userId],
      );
      const userName = userRes.rows[0]?.full_name ?? actor.email;

      const result = await aiService.chat({
        prompt: req.body.prompt,
        userId: actor.userId,
        userName,
        role: actor.role,
        organizationId: actor.organizationId,
        organizationName: actor.organizationName,
        correlationId: req.correlationId,
        simulateFailure: req.body.simulateFailure,
      });

      if (req.body.stream) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        const words = result.content.split(/(\s+)/);
        for (let i = 0; i < words.length; i += 6) {
          if (res.writableEnded) break;
          const delta = words.slice(i, i + 6).join('');
          const done = i + 6 >= words.length;
          res.write(
            JSON.stringify({
              delta,
              done,
              ...(done
                ? {
                    sources: result.sources,
                    explanation: result.explanation,
                    isSuggestion: result.isSuggestion,
                    correlationId: result.correlationId,
                  }
                : {}),
            }) + '\n',
          );
        }
        res.end();
        return;
      }

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/ai/form-assist', validateBody(aiFormAssistSchema), async (req, res, next) => {
    metricsCounter.aiRequests += 1;
    try {
      const suggestion = await aiService.assistForm({
        formType: req.body.formType,
        titleHint: req.body.titleHint,
        organizationId: req.actor!.organizationId,
        organizationName: req.actor!.organizationName,
        role: req.actor!.role,
        correlationId: req.correlationId,
        simulateFailure: req.body.simulateFailure,
      });
      res.json(suggestion);
    } catch (err) {
      next(err);
    }
  });

  // Human-in-the-loop Agentic Action Proposals (Assessments 04, 07, 10)
  router.get('/ai/proposals', async (req, res, next) => {
    try {
      const list = await db.query(
        `SELECT id, action_type, action_payload, idempotency_key, status, proposed_by_user_id, approved_by_user_id, created_at, approved_at
         FROM ai_action_proposals
         WHERE organization_id = $1
         ORDER BY created_at DESC LIMIT 30`,
        [req.actor!.organizationId],
      );
      res.json({ proposals: list.rows });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/ai/proposals',
    validateBody(createProposalSchema),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const existing = await db.query(
          'SELECT * FROM ai_action_proposals WHERE organization_id = $1 AND idempotency_key = $2',
          [actor.organizationId, req.body.idempotencyKey],
        );
        if (existing.rowCount > 0) {
          res.status(200).json({ proposal: existing.rows[0], deduplicated: true });
          return;
        }

        const id = `PRP-${randomUUID().slice(0, 6).toUpperCase()}`;
        await db.query(
          `INSERT INTO ai_action_proposals (id, organization_id, proposed_by_user_id, action_type, action_payload, idempotency_key, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending_approval')`,
          [
            id,
            actor.organizationId,
            actor.userId,
            req.body.actionType,
            JSON.stringify(req.body.payload),
            req.body.idempotencyKey,
          ],
        );
        const created = await db.query('SELECT * FROM ai_action_proposals WHERE id = $1', [id]);
        res.status(201).json({ proposal: created.rows[0], deduplicated: false });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/ai/proposals/:id/approve',
    requireRole('organization_owner', 'project_manager'),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const result = await db.withTransaction(async (tx) => {
          const propRes = await tx.query<{
            id: string;
            action_type: string;
            action_payload: Record<string, unknown> | string;
            status: string;
          }>(
            'SELECT id, action_type, action_payload, status FROM ai_action_proposals WHERE id = $1 AND organization_id = $2',
            [req.params.id, actor.organizationId],
          );
          if (propRes.rowCount === 0) {
            throw new NotFoundError('AI proposal not found in your organization.');
          }
          const prop = propRes.rows[0];
          if (prop.status !== 'pending_approval') {
            throw new ConflictError(`Proposal already processed (${prop.status}).`);
          }

          const payload =
            typeof prop.action_payload === 'string'
              ? (JSON.parse(prop.action_payload) as Record<string, unknown>)
              : prop.action_payload;

          let executionResult: Record<string, unknown> = {};
          if (prop.action_type === 'mark_task_done_proposal' && typeof payload.taskId === 'string') {
            const upd = await tx.query(
              `UPDATE tasks SET status = 'done', version = version + 1, updated_at = NOW()
               WHERE id = $1 AND organization_id = $2 RETURNING id, status`,
              [payload.taskId, actor.organizationId],
            );
            if (upd.rowCount === 0) {
              throw new NotFoundError('Target task for proposal was not found.');
            }
            executionResult = { updatedTaskId: payload.taskId, status: 'done' };
          } else if (prop.action_type === 'create_task_proposal' && typeof payload.projectId === 'string') {
            const projCheck = await tx.query(
              'SELECT id FROM projects WHERE id = $1 AND organization_id = $2',
              [payload.projectId, actor.organizationId],
            );
            if (projCheck.rowCount === 0) {
              throw new NotFoundError('Target project for proposal was not found.');
            }
            const taskId = `TSK-${randomUUID().slice(0, 6).toUpperCase()}`;
            await tx.query(
              `INSERT INTO tasks (id, organization_id, project_id, title, description, status, priority, assignee_name, due_date, version)
               VALUES ($1, $2, $3, $4, $5, 'todo', $6, 'Unassigned', '2027-01-15', 1)`,
              [
                taskId,
                actor.organizationId,
                payload.projectId,
                String(payload.title ?? 'AI Proposed Task'),
                String(payload.description ?? 'Created via approved AI action proposal.'),
                String(payload.priority ?? 'medium'),
              ],
            );
            executionResult = { createdTaskId: taskId };
          }

          await tx.query(
            `UPDATE ai_action_proposals
             SET status = 'approved_executed', approved_by_user_id = $1, result_json = $2, approved_at = NOW()
             WHERE id = $3`,
            [actor.userId, JSON.stringify(executionResult), prop.id],
          );

          await activityService.record(
            {
              organizationId: actor.organizationId,
              entityType: 'ai_proposal',
              entityId: prop.id,
              actorUserId: actor.userId,
              actorName: actor.email,
              action: 'ai.proposal_approved',
              metadata: executionResult,
              correlationId: req.correlationId,
            },
            tx,
          );

          await auditService.record(
            {
              organizationId: actor.organizationId,
              actorUserId: actor.userId,
              actorRole: actor.role,
              action: 'ai.proposal_approved',
              resourceType: 'ai_action_proposal',
              resourceId: prop.id,
              outcome: 'allowed',
              correlationId: req.correlationId,
              details: executionResult,
            },
            tx,
          );

          return executionResult;
        });

        res.json({ approved: true, result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
