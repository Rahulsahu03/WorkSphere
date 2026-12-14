import { Router } from 'express';
import type { DbClient } from '../../db/client';
import { createAuthMiddleware } from '../../middleware/auth';
import { ActivityService } from '../../services/activity.service';

export function createActivityRouter(db: DbClient): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);
  const activityService = new ActivityService(db);

  router.get('/activity', authenticate, async (req, res, next) => {
    try {
      const entityId = typeof req.query.entityId === 'string' ? req.query.entityId : undefined;
      const events = await activityService.list(req.actor!.organizationId, entityId, 50);
      res.json({ activity: events });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
