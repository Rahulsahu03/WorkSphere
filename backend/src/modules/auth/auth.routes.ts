import { Router } from 'express';
import type { DbClient } from '../../db/client';
import { createAuthMiddleware } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { AuditService } from '../../services/audit.service';
import {
  loginSchema,
  profileUpdateSchema,
  refreshSchema,
  registerSchema,
} from './auth.schema';
import { AuthService } from './auth.service';

export function createAuthRouter(db: DbClient): Router {
  const router = Router();
  const auditService = new AuditService(db);
  const authService = new AuthService(db, auditService);
  const authenticate = createAuthMiddleware(db);

  router.post('/register', validateBody(registerSchema), async (req, res, next) => {
    try {
      const result = await authService.register(req.body, req.correlationId, req.ip);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', validateBody(loginSchema), async (req, res, next) => {
    try {
      const result = await authService.login(req.body, req.correlationId, req.ip);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', validateBody(refreshSchema), async (req, res, next) => {
    try {
      const result = await authService.refresh(req.body.refreshToken, req.correlationId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', authenticate, async (req, res, next) => {
    try {
      const refreshToken =
        typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined;
      await authService.logout(
        refreshToken,
        req.actor!.userId,
        req.actor!.organizationId,
        req.correlationId,
      );
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const profile = await authService.getMe(
        req.actor!.userId,
        req.actor!.organizationId,
      );
      res.json({ user: profile });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/profile',
    authenticate,
    validateBody(profileUpdateSchema),
    async (req, res, next) => {
      try {
        const updated = await authService.updateProfile(
          req.actor!.userId,
          req.actor!.organizationId,
          req.body,
        );
        res.json({ user: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
