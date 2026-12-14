import type { NextFunction, Request, Response } from 'express';
import type { DbClient } from '../db/client';
import { type UserRole, verifyAccessToken } from '../utils/crypto';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AuthenticatedActor {
  userId: string;
  email: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
}

declare global {
  namespace Express {
    interface Request {
      actor?: AuthenticatedActor;
    }
  }
}

export function createAuthMiddleware(db: DbClient) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const authHeader = req.header('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing or malformed Authorization Bearer token.');
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        throw new UnauthorizedError('Empty Bearer token.');
      }

      let claims;
      try {
        claims = verifyAccessToken(token);
      } catch {
        throw new UnauthorizedError('Access token is invalid or expired.');
      }

      // Verify live membership / user existence in database on every request
      const membershipResult = await db.query<{
        role: UserRole;
        status: string;
        org_name: string;
      }>(
        `SELECT m.role, m.status, o.name AS org_name
         FROM organization_memberships m
         JOIN organizations o ON o.id = m.organization_id
         WHERE m.user_id = $1 AND m.organization_id = $2`,
        [claims.sub, claims.organizationId],
      );

      if (membershipResult.rowCount === 0) {
        throw new UnauthorizedError('Membership not found for this organization.');
      }

      const row = membershipResult.rows[0];
      if (row.status !== 'active') {
        throw new ForbiddenError('Your membership in this organization is suspended.');
      }

      req.actor = {
        userId: claims.sub,
        email: claims.email,
        role: row.role,
        organizationId: claims.organizationId,
        organizationName: row.org_name,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.actor) {
      return next(new UnauthorizedError());
    }
    if (!allowedRoles.includes(req.actor.role)) {
      return next(
        new ForbiddenError(
          `Role '${req.actor.role}' is not permitted to perform this operation.`,
        ),
      );
    }
    next();
  };
}

export function getEffectiveOrganizationId(req: Request, requestedOrgId?: string): string {
  if (!req.actor) {
    throw new UnauthorizedError();
  }
  if (req.actor.role === 'platform_admin' && requestedOrgId) {
    return requestedOrgId;
  }
  if (requestedOrgId && requestedOrgId !== req.actor.organizationId) {
    throw new ForbiddenError('Cross-tenant access is strictly prohibited.');
  }
  return req.actor.organizationId;
}
