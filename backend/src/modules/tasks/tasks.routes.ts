import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env';
import type { DbClient } from '../../db/client';
import type { ResilientJobQueue } from '../../jobs/job-queue';
import { createAuthMiddleware, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { ActivityService } from '../../services/activity.service';
import { LocalStorageAdapter } from '../../services/storage.service';
import { sha256 } from '../../utils/crypto';
import { computeDeterministicEmbedding } from '../../utils/embeddings';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors';

const createTaskSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(8).max(500),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  assigneeName: z.string().trim().min(2).max(60),
  dueDate: z.string().min(1),
});

const updateTaskSchema = z.object({
  title: z.string().trim().min(3).max(100).optional(),
  description: z.string().trim().min(8).max(500).optional(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigneeName: z.string().trim().min(2).max(60).optional(),
  dueDate: z.string().min(1).optional(),
  version: z.number().int().positive().optional(),
});

const createSubtaskSchema = z.object({
  title: z.string().trim().min(2).max(120),
});

const updateSubtaskSchema = z.object({
  completed: z.boolean(),
});

const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

interface TaskRow {
  id: string;
  organization_id: string;
  project_id: string;
  project_name: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee_user_id: string | null;
  assignee_name: string;
  due_date: string;
  version: number;
  updated_at: string;
}

function isTaskOverdue(dueDate: string, status: string): boolean {
  if (status === 'done') return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  // Compare date-only safely
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due.getTime() < today.getTime();
}

function formatTask(row: TaskRow) {
  return {
    id: row.id,
    organizationId: row.organization_id,
    projectId: row.project_id,
    projectName: row.project_name,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    assigneeName: row.assignee_name,
    assigneeRole: 'Team Member',
    dueDate: row.due_date,
    isOverdue: isTaskOverdue(row.due_date, row.status),
    version: Number(row.version),
    updatedAt: row.updated_at,
  };
}

export function createTasksRouter(db: DbClient, jobQueue: ResilientJobQueue): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);
  const activityService = new ActivityService(db);
  const storage = new LocalStorageAdapter();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: env.MAX_UPLOAD_BYTES },
  });

  router.use(authenticate);

  router.get('/tasks', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const isGlobalAdmin = actor.role === 'platform_admin';
      const params: unknown[] = [];
      const conditions: string[] = [];

      if (!isGlobalAdmin) {
        params.push(actor.organizationId);
        conditions.push(`t.organization_id = $${params.length}`);
      }

      if (req.query.assigneeOnly === 'true') {
        const userRow = await db.query<{ full_name: string }>(
          'SELECT full_name FROM users WHERE id = $1',
          [actor.userId],
        );
        const fullName = userRow.rows[0]?.full_name ?? '';
        params.push(fullName);
        conditions.push(`LOWER(t.assignee_name) = LOWER($${params.length})`);
      }

      if (typeof req.query.projectId === 'string' && req.query.projectId) {
        params.push(req.query.projectId);
        conditions.push(`t.project_id = $${params.length}`);
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await db.query<TaskRow>(
        `SELECT t.*, p.name AS project_name
         FROM tasks t
         JOIN projects p ON p.id = t.project_id
         ${whereClause}
         ORDER BY t.updated_at DESC`,
        params,
      );

      res.json({ tasks: result.rows.map(formatTask) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tasks/:id', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const taskRes = await db.query<TaskRow>(
        `SELECT t.*, p.name AS project_name
         FROM tasks t
         JOIN projects p ON p.id = t.project_id
         WHERE t.id = $1 AND t.organization_id = $2`,
        [req.params.id, actor.organizationId],
      );
      if (taskRes.rowCount === 0) {
        throw new NotFoundError('Task not found in your organization.');
      }

      const task = formatTask(taskRes.rows[0]);
      const [subtasksRes, commentsRes, attachmentsRes, activity] = await Promise.all([
        db.query(
          'SELECT id, task_id, title, completed, created_at FROM subtasks WHERE task_id = $1 AND organization_id = $2 ORDER BY created_at ASC',
          [task.id, actor.organizationId],
        ),
        db.query(
          'SELECT id, task_id, author_user_id, author_name, body, created_at FROM comments WHERE task_id = $1 AND organization_id = $2 ORDER BY created_at ASC',
          [task.id, actor.organizationId],
        ),
        db.query(
          'SELECT id, task_id, original_name, mime_type, size_bytes, uploaded_by_user_id, created_at FROM attachments WHERE task_id = $1 AND organization_id = $2 ORDER BY created_at DESC',
          [task.id, actor.organizationId],
        ),
        activityService.list(actor.organizationId, task.id, 30),
      ]);

      res.json({
        task,
        subtasks: subtasksRes.rows,
        comments: commentsRes.rows,
        attachments: attachmentsRes.rows,
        activity,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/tasks',
    requireRole('organization_owner', 'project_manager', 'team_member'),
    validateBody(createTaskSchema),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const projRes = await db.query<{ id: string; name: string }>(
          'SELECT id, name FROM projects WHERE id = $1 AND organization_id = $2',
          [req.body.projectId, actor.organizationId],
        );
        if (projRes.rowCount === 0) {
          throw new NotFoundError('Target project does not exist in your organization.');
        }

        const actorUserRes = await db.query<{ full_name: string }>(
          'SELECT full_name FROM users WHERE id = $1',
          [actor.userId],
        );
        const actorName = actorUserRes.rows[0]?.full_name ?? actor.email;

        const id = `TSK-${randomUUID().slice(0, 6).toUpperCase()}`;
        await db.withTransaction(async (tx) => {
          await tx.query(
            `INSERT INTO tasks (id, organization_id, project_id, title, description, status, priority, assignee_name, due_date, version)
             VALUES ($1, $2, $3, $4, $5, 'todo', $6, $7, $8, 1)`,
            [
              id,
              actor.organizationId,
              req.body.projectId,
              req.body.title,
              req.body.description,
              req.body.priority,
              req.body.assigneeName,
              req.body.dueDate,
            ],
          );

          const chunkText = `Task ${id} (${req.body.title}): ${req.body.description} Status: todo. Priority: ${req.body.priority}. Assignee: ${req.body.assigneeName}. Due: ${req.body.dueDate}.`;
          await tx.query(
            `INSERT INTO ai_document_chunks (id, organization_id, source_type, source_id, access_scope, title, content, content_hash, embedding_version, embedding_json)
             VALUES ($1, $2, 'task', $3, 'organization', $4, $5, $6, 'v1-bow64', $7)
             ON CONFLICT (organization_id, source_type, source_id) DO UPDATE
               SET title = EXCLUDED.title, content = EXCLUDED.content, content_hash = EXCLUDED.content_hash,
                   embedding_json = EXCLUDED.embedding_json, updated_at = NOW()`,
            [
              `chk-task-${id}`,
              actor.organizationId,
              id,
              `${id}: ${req.body.title}`,
              chunkText,
              sha256(chunkText),
              JSON.stringify(computeDeterministicEmbedding(chunkText)),
            ],
          );

          await activityService.record(
            {
              organizationId: actor.organizationId,
              entityType: 'task',
              entityId: id,
              actorUserId: actor.userId,
              actorName,
              action: 'task.created',
              metadata: { title: req.body.title, priority: req.body.priority },
              correlationId: req.correlationId,
            },
            tx,
          );

          await jobQueue.enqueue(
            {
              organizationId: actor.organizationId,
              jobType: 'workflow.evaluate',
              idempotencyKey: `task.created:${id}:v1`,
              payload: {
                triggerEvent: 'task.created',
                eventKey: `${id}:v1`,
                entityId: id,
                taskStatus: 'todo',
                priority: req.body.priority,
                title: req.body.title,
                actorName,
              },
            },
            tx,
          );
        });

        await jobQueue.processPendingBatch(5);

        const createdRes = await db.query<TaskRow>(
          `SELECT t.*, p.name AS project_name FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = $1`,
          [id],
        );
        res.status(201).json({ task: formatTask(createdRes.rows[0]) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Optimistic Concurrency Control for Task updates (Capstone Challenge)
  router.patch(
    '/tasks/:id',
    requireRole('organization_owner', 'project_manager', 'team_member'),
    validateBody(updateTaskSchema),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const actorUserRes = await db.query<{ full_name: string }>(
          'SELECT full_name FROM users WHERE id = $1',
          [actor.userId],
        );
        const actorName = actorUserRes.rows[0]?.full_name ?? actor.email;

        const updatedRow = await db.withTransaction(async (tx) => {
          const currentRes = await tx.query<TaskRow>(
            `SELECT t.*, p.name AS project_name
             FROM tasks t JOIN projects p ON p.id = t.project_id
             WHERE t.id = $1 AND t.organization_id = $2`,
            [req.params.id, actor.organizationId],
          );
          if (currentRes.rowCount === 0) {
            throw new NotFoundError('Task not found in your organization.');
          }
          const current = currentRes.rows[0];

          if (
            req.body.version !== undefined &&
            Number(current.version) !== req.body.version
          ) {
            throw new ConflictError(
              'Stale update rejected: another user updated this task. Reload latest task state.',
              { currentVersion: Number(current.version), task: formatTask(current) },
            );
          }

          const nextTitle = req.body.title ?? current.title;
          const nextDesc = req.body.description ?? current.description;
          const nextStatus = req.body.status ?? current.status;
          const nextPriority = req.body.priority ?? current.priority;
          const nextAssignee = req.body.assigneeName ?? current.assignee_name;
          const nextDueDate = req.body.dueDate ?? current.due_date;
          const nextVersion = Number(current.version) + 1;

          const updateRes = await tx.query<TaskRow>(
            `UPDATE tasks
             SET title = $1, description = $2, status = $3, priority = $4,
                 assignee_name = $5, due_date = $6, version = version + 1, updated_at = NOW()
             WHERE id = $7 AND organization_id = $8 AND version = $9
             RETURNING *`,
            [
              nextTitle,
              nextDesc,
              nextStatus,
              nextPriority,
              nextAssignee,
              nextDueDate,
              current.id,
              actor.organizationId,
              current.version,
            ],
          );

          if (updateRes.rowCount === 0) {
            throw new ConflictError('Concurrent modification detected while saving task.');
          }

          const chunkText = `Task ${current.id} (${nextTitle}): ${nextDesc} Status: ${nextStatus}. Priority: ${nextPriority}. Assignee: ${nextAssignee}. Due: ${nextDueDate}.`;
          await tx.query(
            `UPDATE ai_document_chunks
             SET title = $1, content = $2, content_hash = $3, embedding_json = $4, updated_at = NOW()
             WHERE organization_id = $5 AND source_type = 'task' AND source_id = $6`,
            [
              `${current.id}: ${nextTitle}`,
              chunkText,
              sha256(chunkText),
              JSON.stringify(computeDeterministicEmbedding(chunkText)),
              actor.organizationId,
              current.id,
            ],
          );

          await activityService.record(
            {
              organizationId: actor.organizationId,
              entityType: 'task',
              entityId: current.id,
              actorUserId: actor.userId,
              actorName,
              action:
                req.body.status && req.body.status !== current.status
                  ? 'task.status_changed'
                  : 'task.updated',
              metadata: {
                fromStatus: current.status,
                toStatus: nextStatus,
                version: nextVersion,
              },
              correlationId: req.correlationId,
            },
            tx,
          );

          if (req.body.status && req.body.status !== current.status) {
            await jobQueue.enqueue(
              {
                organizationId: actor.organizationId,
                jobType: 'workflow.evaluate',
                idempotencyKey: `task.status_changed:${current.id}:v${nextVersion}`,
                payload: {
                  triggerEvent: 'task.status_changed',
                  eventKey: `${current.id}:v${nextVersion}`,
                  entityId: current.id,
                  taskStatus: nextStatus,
                  priority: nextPriority,
                  title: nextTitle,
                  actorName,
                },
              },
              tx,
            );
          }

          return { ...updateRes.rows[0], project_name: current.project_name };
        });

        await jobQueue.processPendingBatch(5);

        res.json({ task: formatTask(updatedRow) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Subtasks
  router.post(
    '/tasks/:taskId/subtasks',
    requireRole('organization_owner', 'project_manager', 'team_member'),
    validateBody(createSubtaskSchema),
    async (req, res, next) => {
      try {
        const orgId = req.actor!.organizationId;
        const check = await db.query(
          'SELECT id FROM tasks WHERE id = $1 AND organization_id = $2',
          [req.params.taskId, orgId],
        );
        if (check.rowCount === 0) throw new NotFoundError('Task not found in your organization.');

        const id = `SUB-${randomUUID().slice(0, 6).toUpperCase()}`;
        await db.query(
          'INSERT INTO subtasks (id, organization_id, task_id, title, completed) VALUES ($1, $2, $3, $4, false)',
          [id, orgId, req.params.taskId, req.body.title],
        );
        const created = await db.query('SELECT * FROM subtasks WHERE id = $1', [id]);
        res.status(201).json({ subtask: created.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/subtasks/:subtaskId',
    requireRole('organization_owner', 'project_manager', 'team_member'),
    validateBody(updateSubtaskSchema),
    async (req, res, next) => {
      try {
        const upd = await db.query(
          'UPDATE subtasks SET completed = $1 WHERE id = $2 AND organization_id = $3 RETURNING *',
          [req.body.completed, req.params.subtaskId, req.actor!.organizationId],
        );
        if (upd.rowCount === 0) throw new NotFoundError('Subtask not found.');
        res.json({ subtask: upd.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  // Comments
  router.post(
    '/tasks/:taskId/comments',
    requireRole('organization_owner', 'project_manager', 'team_member'),
    validateBody(createCommentSchema),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const check = await db.query(
          'SELECT id FROM tasks WHERE id = $1 AND organization_id = $2',
          [req.params.taskId, actor.organizationId],
        );
        if (check.rowCount === 0) throw new NotFoundError('Task not found in your organization.');

        const userRes = await db.query<{ full_name: string }>(
          'SELECT full_name FROM users WHERE id = $1',
          [actor.userId],
        );
        const authorName = userRes.rows[0]?.full_name ?? actor.email;
        const id = `CMT-${randomUUID().slice(0, 6).toUpperCase()}`;

        await db.withTransaction(async (tx) => {
          await tx.query(
            `INSERT INTO comments (id, organization_id, task_id, author_user_id, author_name, body)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [id, actor.organizationId, req.params.taskId, actor.userId, authorName, req.body.body],
          );
          await activityService.record(
            {
              organizationId: actor.organizationId,
              entityType: 'task',
              entityId: req.params.taskId,
              actorUserId: actor.userId,
              actorName: authorName,
              action: 'comment.added',
              metadata: { commentId: id },
              correlationId: req.correlationId,
            },
            tx,
          );
        });

        const created = await db.query('SELECT * FROM comments WHERE id = $1', [id]);
        res.status(201).json({ comment: created.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  // File Attachments (Upload & Tenant-Protected Download)
  router.post(
    '/tasks/:taskId/attachments',
    requireRole('organization_owner', 'project_manager', 'team_member'),
    upload.single('file'),
    async (req, res, next) => {
      try {
        const actor = req.actor!;
        const taskCheck = await db.query<{ id: string; project_id: string }>(
          'SELECT id, project_id FROM tasks WHERE id = $1 AND organization_id = $2',
          [req.params.taskId, actor.organizationId],
        );
        if (taskCheck.rowCount === 0) {
          throw new NotFoundError('Task not found in your organization.');
        }

        if (!req.file) {
          throw new ValidationError('No file provided in multipart field "file".');
        }

        const saved = await storage.saveFile({
          organizationId: actor.organizationId,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          buffer: req.file.buffer,
        });

        const attId = `ATT-${randomUUID().slice(0, 6).toUpperCase()}`;
        await db.query(
          `INSERT INTO attachments (id, organization_id, project_id, task_id, uploaded_by_user_id, original_name, stored_name, mime_type, size_bytes, storage_provider)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            attId,
            actor.organizationId,
            taskCheck.rows[0].project_id,
            req.params.taskId,
            actor.userId,
            saved.originalName,
            saved.storedName,
            saved.mimeType,
            saved.sizeBytes,
            saved.storageProvider,
          ],
        );

        const created = await db.query(
          'SELECT id, task_id, original_name, mime_type, size_bytes, created_at FROM attachments WHERE id = $1',
          [attId],
        );
        res.status(201).json({ attachment: created.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/attachments/:id/download', async (req, res, next) => {
    try {
      const attRes = await db.query<{
        id: string;
        organization_id: string;
        original_name: string;
        stored_name: string;
        mime_type: string;
      }>(
        'SELECT id, organization_id, original_name, stored_name, mime_type FROM attachments WHERE id = $1 AND organization_id = $2',
        [req.params.id, req.actor!.organizationId],
      );
      if (attRes.rowCount === 0) {
        throw new NotFoundError('Attachment not found in your organization.');
      }

      const row = attRes.rows[0];
      const buffer = await storage.readFile(row.organization_id, row.stored_name);
      res.setHeader('Content-Type', row.mime_type);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${row.original_name}"`,
      );
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
