import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../../db/client';
import { createAuthMiddleware, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { ActivityService } from '../../services/activity.service';
import { AuditService } from '../../services/audit.service';
import { sha256 } from '../../utils/crypto';
import { computeDeterministicEmbedding } from '../../utils/embeddings';
import { ConflictError, NotFoundError } from '../../utils/errors';

const createProjectSchema = z.object({
  name: z.string().trim().min(3).max(80),
  code: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .regex(/^[A-Za-z0-9-]+$/),
  description: z.string().trim().min(10).max(500),
  status: z.enum(['planning', 'active', 'at_risk', 'completed']).default('planning'),
  dueDate: z.string().min(1),
  tags: z.array(z.string().trim().min(1)).max(10).optional().default([]),
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(3).max(80).optional(),
  description: z.string().trim().min(10).max(500).optional(),
  status: z.enum(['planning', 'active', 'at_risk', 'completed']).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  dueDate: z.string().min(1).optional(),
  tags: z.array(z.string().trim().min(1)).max(10).optional(),
  version: z.number().int().positive().optional(),
});

const createMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().default(''),
  dueDate: z.string().min(1),
  status: z.enum(['pending', 'in_progress', 'completed']).optional().default('pending'),
});

const updateMilestoneSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed']),
});

interface ProjectRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  description: string;
  status: string;
  progress: number;
  owner_user_id: string;
  owner_name: string;
  due_date: string;
  tags: string[] | string;
  version: number;
  updated_at: string;
  milestone_count?: number;
  completed_milestones?: number;
}

function formatProject(row: ProjectRow) {
  let tags: string[] = [];
  if (Array.isArray(row.tags)) tags = row.tags;
  else if (typeof row.tags === 'string') {
    try {
      tags = JSON.parse(row.tags) as string[];
    } catch {
      tags = [];
    }
  }

  return {
    id: row.id,
    organizationId: row.organization_id,
    code: row.code,
    name: row.name,
    description: row.description,
    status: row.status,
    progress: Number(row.progress),
    ownerName: row.owner_name,
    dueDate: row.due_date,
    milestoneCount: Number(row.milestone_count ?? 0),
    completedMilestones: Number(row.completed_milestones ?? 0),
    tags,
    version: Number(row.version),
    updatedAt: row.updated_at,
  };
}

export function createProjectsRouter(db: DbClient): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);
  const activityService = new ActivityService(db);
  const auditService = new AuditService(db);

  router.use(authenticate);

  router.get('/projects', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const isGlobalAdmin = actor.role === 'platform_admin';
      const statusFilter =
        typeof req.query.status === 'string' && req.query.status !== 'all'
          ? req.query.status
          : null;

      const params: unknown[] = [];
      const conditions: string[] = [];

      if (!isGlobalAdmin) {
        params.push(actor.organizationId);
        conditions.push(`p.organization_id = $${params.length}`);
      }
      if (statusFilter) {
        params.push(statusFilter);
        conditions.push(`p.status = $${params.length}`);
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await db.query<ProjectRow>(
        `SELECT p.*
         FROM projects p
         ${whereClause}
         ORDER BY p.updated_at DESC`,
        params,
      );

      const msRes = await db.query<{ project_id: string; status: string }>(
        isGlobalAdmin
          ? 'SELECT project_id, status FROM milestones'
          : 'SELECT project_id, status FROM milestones WHERE organization_id = $1',
        isGlobalAdmin ? [] : [actor.organizationId],
      );

      const msCounts = new Map<string, { total: number; completed: number }>();
      for (const m of msRes.rows) {
        const curr = msCounts.get(m.project_id) ?? { total: 0, completed: 0 };
        curr.total += 1;
        if (m.status === 'completed') curr.completed += 1;
        msCounts.set(m.project_id, curr);
      }

      res.json({
        projects: result.rows.map((r) =>
          formatProject({
            ...r,
            milestone_count: msCounts.get(r.id)?.total ?? 0,
            completed_milestones: msCounts.get(r.id)?.completed ?? 0,
          }),
        ),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects/:id', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const params: unknown[] = [req.params.id];
      const orgFilter =
        actor.role === 'platform_admin'
          ? ''
          : (() => {
              params.push(actor.organizationId);
              return `AND p.organization_id = $${params.length}`;
            })();

      const projectRes = await db.query<ProjectRow>(
        `SELECT p.*
         FROM projects p
         WHERE p.id = $1 ${orgFilter}`,
        params,
      );

      if (projectRes.rowCount === 0) {
        throw new NotFoundError('Project not found in your organization.');
      }

      const rawProject = projectRes.rows[0];
      const [milestonesRes, activity] = await Promise.all([
        db.query<{
          id: string;
          organization_id: string;
          project_id: string;
          title: string;
          description: string;
          status: string;
          due_date: string;
          completed_at: string | null;
          created_at: string;
        }>(
          `SELECT id, organization_id, project_id, title, description, status, due_date, completed_at, created_at
           FROM milestones WHERE project_id = $1 AND organization_id = $2 ORDER BY due_date ASC`,
          [rawProject.id, rawProject.organization_id],
        ),
        activityService.list(rawProject.organization_id, rawProject.id, 30),
      ]);

      const project = formatProject({
        ...rawProject,
        milestone_count: milestonesRes.rows.length,
        completed_milestones: milestonesRes.rows.filter((m) => m.status === 'completed').length,
      });

      res.json({
        project,
        milestones: milestonesRes.rows,
        activity,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/projects',
    requireRole('organization_owner', 'project_manager'),
    validateBody(createProjectSchema),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const code = req.body.code.toUpperCase();

        const dup = await db.query(
          'SELECT id FROM projects WHERE organization_id = $1 AND code = $2',
          [actor.organizationId, code],
        );
        if (dup.rowCount > 0) {
          throw new ConflictError(`Project code '${code}' already exists in your organization.`);
        }

        const userRow = await db.query<{ full_name: string }>(
          'SELECT full_name FROM users WHERE id = $1',
          [actor.userId],
        );
        const ownerName = userRow.rows[0]?.full_name ?? actor.email;

        const id = `PRJ-${randomUUID().slice(0, 6).toUpperCase()}`;
        const progress = req.body.status === 'completed' ? 100 : req.body.status === 'active' ? 15 : 0;

        await db.withTransaction(async (tx) => {
          await tx.query(
            `INSERT INTO projects (id, organization_id, code, name, description, status, progress, owner_user_id, owner_name, due_date, tags, version)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1)`,
            [
              id,
              actor.organizationId,
              code,
              req.body.name,
              req.body.description,
              req.body.status,
              progress,
              actor.userId,
              ownerName,
              req.body.dueDate,
              JSON.stringify(req.body.tags ?? []),
            ],
          );

          const chunkText = `${code} ${req.body.name}: ${req.body.description} Status: ${req.body.status}. Progress: ${progress}%.`;
          await tx.query(
            `INSERT INTO ai_document_chunks (id, organization_id, source_type, source_id, access_scope, title, content, content_hash, embedding_version, embedding_json)
             VALUES ($1, $2, 'project', $3, 'organization', $4, $5, $6, 'v1-bow64', $7)
             ON CONFLICT (organization_id, source_type, source_id) DO UPDATE
               SET title = EXCLUDED.title, content = EXCLUDED.content, content_hash = EXCLUDED.content_hash,
                   embedding_json = EXCLUDED.embedding_json, updated_at = NOW()`,
            [
              `chk-proj-${id}`,
              actor.organizationId,
              id,
              `${code}: ${req.body.name}`,
              chunkText,
              sha256(chunkText),
              JSON.stringify(computeDeterministicEmbedding(chunkText)),
            ],
          );

          await activityService.record(
            {
              organizationId: actor.organizationId,
              entityType: 'project',
              entityId: id,
              actorUserId: actor.userId,
              actorName: ownerName,
              action: 'project.created',
              metadata: { code, name: req.body.name },
              correlationId: req.correlationId,
            },
            tx,
          );

          await auditService.record(
            {
              organizationId: actor.organizationId,
              actorUserId: actor.userId,
              actorRole: actor.role,
              action: 'project.created',
              resourceType: 'project',
              resourceId: id,
              outcome: 'allowed',
              correlationId: req.correlationId,
            },
            tx,
          );
        });

        const createdRes = await db.query<ProjectRow>('SELECT * FROM projects WHERE id = $1', [id]);
        res.status(201).json({ project: formatProject(createdRes.rows[0]) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/projects/:id',
    requireRole('organization_owner', 'project_manager'),
    validateBody(updateProjectSchema),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const existingRes = await db.query<ProjectRow>(
          'SELECT * FROM projects WHERE id = $1 AND organization_id = $2',
          [req.params.id, actor.organizationId],
        );
        if (existingRes.rowCount === 0) {
          throw new NotFoundError('Project not found in your organization.');
        }

        const current = existingRes.rows[0];
        if (req.body.version !== undefined && Number(current.version) !== req.body.version) {
          throw new ConflictError(
            'Project was modified concurrently by another user. Reload and retry.',
            { currentVersion: Number(current.version), project: formatProject(current) },
          );
        }

        const nextName = req.body.name ?? current.name;
        const nextDesc = req.body.description ?? current.description;
        const nextStatus = req.body.status ?? current.status;
        const nextProgress = req.body.progress ?? current.progress;
        const nextDueDate = req.body.dueDate ?? current.due_date;
        const nextTags =
          req.body.tags !== undefined ? JSON.stringify(req.body.tags) : JSON.stringify(formatProject(current).tags);

        await db.withTransaction(async (tx) => {
          await tx.query(
            `UPDATE projects
             SET name = $1, description = $2, status = $3, progress = $4, due_date = $5,
                 tags = $6, version = version + 1, updated_at = NOW()
             WHERE id = $7 AND organization_id = $8`,
            [
              nextName,
              nextDesc,
              nextStatus,
              nextProgress,
              nextDueDate,
              nextTags,
              current.id,
              actor.organizationId,
            ],
          );

          const chunkText = `${current.code} ${nextName}: ${nextDesc} Status: ${nextStatus}. Progress: ${nextProgress}%.`;
          await tx.query(
            `UPDATE ai_document_chunks
             SET title = $1, content = $2, content_hash = $3, embedding_json = $4, updated_at = NOW()
             WHERE organization_id = $5 AND source_type = 'project' AND source_id = $6`,
            [
              `${current.code}: ${nextName}`,
              chunkText,
              sha256(chunkText),
              JSON.stringify(computeDeterministicEmbedding(chunkText)),
              actor.organizationId,
              current.id,
            ],
          );
        });

        const updatedRes = await db.query<ProjectRow>('SELECT * FROM projects WHERE id = $1', [current.id]);
        res.json({ project: formatProject(updatedRes.rows[0]) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Milestones
  router.get('/projects/:projectId/milestones', async (req, res, next) => {
    try {
      const resMs = await db.query(
        `SELECT id, organization_id, project_id, title, description, status, due_date, completed_at, created_at
         FROM milestones
         WHERE project_id = $1 AND organization_id = $2
         ORDER BY due_date ASC`,
        [req.params.projectId, req.actor!.organizationId],
      );
      res.json({ milestones: resMs.rows });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/projects/:projectId/milestones',
    requireRole('organization_owner', 'project_manager'),
    validateBody(createMilestoneSchema),
    async (req, res, next) => {
      try {
        const orgId = req.actor!.organizationId;
        const projCheck = await db.query(
          'SELECT id FROM projects WHERE id = $1 AND organization_id = $2',
          [req.params.projectId, orgId],
        );
        if (projCheck.rowCount === 0) {
          throw new NotFoundError('Project not found in your organization.');
        }

        const id = `MS-${randomUUID().slice(0, 6).toUpperCase()}`;
        await db.query(
          `INSERT INTO milestones (id, organization_id, project_id, title, description, status, due_date, completed_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            id,
            orgId,
            req.params.projectId,
            req.body.title,
            req.body.description,
            req.body.status,
            req.body.dueDate,
            req.body.status === 'completed' ? new Date().toISOString() : null,
          ],
        );
        const created = await db.query('SELECT * FROM milestones WHERE id = $1', [id]);
        res.status(201).json({ milestone: created.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/milestones/:id',
    requireRole('organization_owner', 'project_manager'),
    validateBody(updateMilestoneSchema),
    async (req, res, next) => {
      try {
        const completedAt = req.body.status === 'completed' ? new Date().toISOString() : null;
        const upd = await db.query(
          `UPDATE milestones SET status = $1, completed_at = $2
           WHERE id = $3 AND organization_id = $4
           RETURNING *`,
          [req.body.status, completedAt, req.params.id, req.actor!.organizationId],
        );
        if (upd.rowCount === 0) {
          throw new NotFoundError('Milestone not found in your organization.');
        }
        res.json({ milestone: upd.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
