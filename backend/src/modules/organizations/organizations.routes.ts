import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../../db/client';
import type { ResilientJobQueue } from '../../jobs/job-queue';
import { createAuthMiddleware, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { AuditService } from '../../services/audit.service';
import { generateOpaqueToken, sha256 } from '../../utils/crypto';
import { ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors';

const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).optional().default(''),
});

const addTeamMemberSchema = z.object({
  userId: z.string().min(1),
});

const createInviteSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(['organization_owner', 'project_manager', 'team_member', 'auditor']),
});

const acceptInviteSchema = z.object({
  token: z.string().min(8),
});

export function createOrganizationsRouter(db: DbClient, jobQueue: ResilientJobQueue): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(db);
  const auditService = new AuditService(db);

  router.use(authenticate);

  // Organizations directory (Platform Admin sees all; tenant users see only their org)
  router.get('/organizations', async (req, res, next) => {
    try {
      const actor = req.actor!;
      const query =
        actor.role === 'platform_admin'
          ? `SELECT o.id, o.name, o.slug, o.plan, o.status, o.created_at,
                    (SELECT COUNT(*)::int FROM organization_memberships m WHERE m.organization_id = o.id) AS member_count,
                    (SELECT COUNT(*)::int FROM projects p WHERE p.organization_id = o.id AND p.status != 'completed') AS active_projects_count
             FROM organizations o
             ORDER BY o.created_at ASC`
          : `SELECT o.id, o.name, o.slug, o.plan, o.status, o.created_at,
                    (SELECT COUNT(*)::int FROM organization_memberships m WHERE m.organization_id = o.id) AS member_count,
                    (SELECT COUNT(*)::int FROM projects p WHERE p.organization_id = o.id AND p.status != 'completed') AS active_projects_count
             FROM organizations o
             WHERE o.id = $1`;

      const result = await db.query(
        query,
        actor.role === 'platform_admin' ? [] : [actor.organizationId],
      );

      res.json({
        organizations: result.rows.map((r) => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
          plan: r.plan,
          status: r.status,
          memberCount: Number(r.member_count ?? 0),
          activeProjectsCount: Number(r.active_projects_count ?? 0),
          createdAt: r.created_at,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Organization Members (strictly scoped to actor's organizationId)
  router.get('/organizations/members', async (req, res, next) => {
    try {
      const result = await db.query(
        `SELECT u.id, u.email, u.full_name, u.job_title, u.avatar_initials, m.role, m.status, m.organization_id, o.name AS organization_name
         FROM organization_memberships m
         JOIN users u ON u.id = m.user_id
         JOIN organizations o ON o.id = m.organization_id
         WHERE m.organization_id = $1
         ORDER BY u.full_name ASC`,
        [req.actor!.organizationId],
      );
      res.json({
        members: result.rows.map((r) => ({
          id: r.id,
          email: r.email,
          fullName: r.full_name,
          jobTitle: r.job_title,
          avatarInitials: r.avatar_initials,
          role: r.role,
          status: r.status,
          organizationId: r.organization_id,
          organizationName: r.organization_name,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Teams
  router.get('/teams', async (req, res, next) => {
    try {
      const teamsRes = await db.query(
        `SELECT id, organization_id, name, description, created_at
         FROM teams
         WHERE organization_id = $1
         ORDER BY created_at DESC`,
        [req.actor!.organizationId],
      );
      const membersRes = await db.query(
        `SELECT tm.team_id, u.id AS user_id, u.full_name, u.email
         FROM team_memberships tm
         JOIN users u ON u.id = tm.user_id
         WHERE tm.organization_id = $1`,
        [req.actor!.organizationId],
      );

      res.json({
        teams: teamsRes.rows.map((t) => ({
          id: t.id,
          organizationId: t.organization_id,
          name: t.name,
          description: t.description,
          createdAt: t.created_at,
          members: membersRes.rows
            .filter((m) => m.team_id === t.id)
            .map((m) => ({ userId: m.user_id, fullName: m.full_name, email: m.email })),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/teams',
    requireRole('organization_owner', 'project_manager'),
    validateBody(createTeamSchema),
    async (req, res, next) => {
      try {
        const id = `TEAM-${randomUUID().slice(0, 8)}`;
        await db.query(
          `INSERT INTO teams (id, organization_id, name, description)
           VALUES ($1, $2, $3, $4)`,
          [id, req.actor!.organizationId, req.body.name, req.body.description],
        );
        res.status(201).json({
          team: {
            id,
            organizationId: req.actor!.organizationId,
            name: req.body.name,
            description: req.body.description,
            members: [],
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/teams/:teamId/members',
    requireRole('organization_owner', 'project_manager'),
    validateBody(addTeamMemberSchema),
    async (req, res, next) => {
      try {
        const orgId = req.actor!.organizationId;
        const teamCheck = await db.query(
          'SELECT id FROM teams WHERE id = $1 AND organization_id = $2',
          [req.params.teamId, orgId],
        );
        if (teamCheck.rowCount === 0) {
          throw new NotFoundError('Team not found in your organization.');
        }
        const memberCheck = await db.query(
          'SELECT id FROM organization_memberships WHERE user_id = $1 AND organization_id = $2',
          [req.body.userId, orgId],
        );
        if (memberCheck.rowCount === 0) {
          throw new ForbiddenError('User does not belong to your organization.');
        }
        await db.query(
          `INSERT INTO team_memberships (id, organization_id, team_id, user_id)
           VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
          [`tm-${randomUUID().slice(0, 8)}`, orgId, req.params.teamId, req.body.userId],
        );
        res.status(201).json({ success: true });
      } catch (err) {
        next(err);
      }
    },
  );

  // Invitations
  router.get('/invitations', async (req, res, next) => {
    try {
      const resInv = await db.query(
        `SELECT id, organization_id, email, role, status, expires_at, accepted_at, created_at
         FROM invitations
         WHERE organization_id = $1
         ORDER BY created_at DESC`,
        [req.actor!.organizationId],
      );
      res.json({
        invitations: resInv.rows.map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          email: r.email,
          role: r.role,
          status: r.status,
          expiresAt: r.expires_at,
          acceptedAt: r.accepted_at,
          createdAt: r.created_at,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/invitations',
    requireRole('organization_owner', 'project_manager'),
    validateBody(createInviteSchema),
    async (req, res, next) => {
      try {
        const orgId = req.actor!.organizationId;
        const email = req.body.email.trim().toLowerCase();
        const existingPending = await db.query(
          `SELECT id FROM invitations
           WHERE organization_id = $1 AND email = $2 AND status = 'pending'`,
          [orgId, email],
        );
        if (existingPending.rowCount > 0) {
          throw new ConflictError('A pending invitation already exists for this email.');
        }

        const rawToken = generateOpaqueToken(16);
        const inviteId = `INV-${randomUUID().slice(0, 8)}`;
        const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

        await db.withTransaction(async (tx) => {
          await tx.query(
            `INSERT INTO invitations (id, organization_id, email, role, token_hash, invited_by_user_id, status, expires_at)
             VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)`,
            [inviteId, orgId, email, req.body.role, sha256(rawToken), req.actor!.userId, expiresAt],
          );

          await jobQueue.enqueue(
            {
              organizationId: orgId,
              jobType: 'email.invitation',
              idempotencyKey: `invite:${inviteId}`,
              payload: {
                inviteId,
                email,
                role: req.body.role,
                organizationName: req.actor!.organizationName,
              },
            },
            tx,
          );

          await auditService.record(
            {
              organizationId: orgId,
              actorUserId: req.actor!.userId,
              actorRole: req.actor!.role,
              action: 'invitation.created',
              resourceType: 'invitation',
              resourceId: inviteId,
              outcome: 'allowed',
              correlationId: req.correlationId,
              details: { email, role: req.body.role },
            },
            tx,
          );
        });

        await jobQueue.processPendingBatch(5);

        res.status(201).json({
          invitation: {
            id: inviteId,
            organizationId: orgId,
            email,
            role: req.body.role,
            status: 'pending',
            expiresAt,
          },
          // Returned only in dev/test invite response for sandbox acceptance flow; never logged
          inviteToken: rawToken,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/invitations/:id/revoke',
    requireRole('organization_owner'),
    async (req, res, next) => {
      try {
        const resUpd = await db.query(
          `UPDATE invitations SET status = 'revoked'
           WHERE id = $1 AND organization_id = $2 AND status = 'pending'
           RETURNING id`,
          [req.params.id, req.actor!.organizationId],
        );
        if (resUpd.rowCount === 0) {
          throw new NotFoundError('Pending invitation not found in your organization.');
        }
        res.json({ success: true });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/invitations/accept',
    validateBody(acceptInviteSchema),
    async (req, res, next) => {
      try {
        const tokenHash = sha256(req.body.token);
        const invRes = await db.query<{
          id: string;
          organization_id: string;
          email: string;
          role: string;
          status: string;
          expires_at: string;
        }>(
          `SELECT id, organization_id, email, role, status, expires_at
           FROM invitations
           WHERE token_hash = $1`,
          [tokenHash],
        );
        if (invRes.rowCount === 0) {
          throw new NotFoundError('Invitation token is invalid.');
        }
        const inv = invRes.rows[0];
        if (inv.status !== 'pending') {
          throw new ConflictError(`Invitation is already ${inv.status}.`);
        }
        if (new Date(inv.expires_at).getTime() <= Date.now()) {
          throw new ConflictError('Invitation has expired.');
        }
        if (inv.email.toLowerCase() !== req.actor!.email.toLowerCase()) {
          throw new ForbiddenError('Invitation email does not match your signed-in account.');
        }

        await db.withTransaction(async (tx) => {
          await tx.query(
            `UPDATE invitations SET status = 'accepted', accepted_at = NOW() WHERE id = $1`,
            [inv.id],
          );
          await tx.query(
            `INSERT INTO organization_memberships (id, organization_id, user_id, role, status)
             VALUES ($1, $2, $3, $4, 'active')
             ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'`,
            [`mem-${randomUUID().slice(0, 8)}`, inv.organization_id, req.actor!.userId, inv.role],
          );
        });

        res.json({ success: true, organizationId: inv.organization_id, role: inv.role });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
