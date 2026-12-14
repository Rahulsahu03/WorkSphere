import { Router } from 'express';
import type { DbClient } from '../../db/client';
import { createAuthMiddleware } from '../../middleware/auth';
import { NotFoundError } from '../../utils/errors';

export function createNotificationsRouter(db: DbClient): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);

  router.use(authenticate);

  router.get('/notifications', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const resNtf = await db.query(
        `SELECT id, organization_id, title, message, severity, read_at, created_at
         FROM notifications
         WHERE organization_id = $1 AND (user_id IS NULL OR user_id = $2)
         ORDER BY created_at DESC
         LIMIT 30`,
        [actor.organizationId, actor.userId],
      );
      res.json({
        notifications: resNtf.rows.map((n) => ({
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

  router.post('/notifications/:id/read', async (req, res, next) => {
    try {
      const upd = await db.query(
        `UPDATE notifications SET read_at = NOW()
         WHERE id = $1 AND organization_id = $2
         RETURNING id`,
        [req.params.id, req.actor!.organizationId],
      );
      if (upd.rowCount === 0) {
        throw new NotFoundError('Notification not found.');
      }
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
