import { Router } from 'express';
import type { DbClient } from '../../db/client';
import { createAuthMiddleware, requireRole } from '../../middleware/auth';
import { AuditService } from '../../services/audit.service';

export function createAuditRouter(db: DbClient): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);
  const auditService = new AuditService(db);

  router.get(
    '/audit',
    authenticate,
    requireRole('platform_admin', 'organization_owner', 'auditor'),
    async (req, res, next) => {
      try {
        const logs = await auditService.list(req.actor!.organizationId, 100);
        res.json({ auditLogs: logs });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
