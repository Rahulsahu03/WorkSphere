import { randomUUID } from 'node:crypto';
import type { DbClient } from '../../db/client';
import { env } from '../../config/env';
import { AuditService } from '../../services/audit.service';
import {
  generateOpaqueToken,
  getInitials,
  hashPassword,
  sha256,
  signAccessToken,
  signRefreshToken,
  type UserRole,
  verifyPassword,
  verifyRefreshToken,
} from '../../utils/crypto';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../utils/errors';

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: {
    id: string;
    email: string;
    fullName: string;
    jobTitle: string;
    role: UserRole;
    organizationId: string;
    organizationName: string;
    avatarInitials: string;
    emailNotifications: boolean;
    workflowDigest: boolean;
  };
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  job_title: string;
  avatar_initials: string;
  email_notifications: boolean;
  workflow_digest: boolean;
  organization_id: string;
  organization_name: string;
  role: UserRole;
  membership_status: string;
}

export class AuthService {
  constructor(
    private readonly db: DbClient,
    private readonly auditService: AuditService,
  ) {}

  async register(
    input: {
      fullName: string;
      email: string;
      organizationName: string;
      role: Exclude<UserRole, 'platform_admin' | 'auditor'>;
      password: string;
    },
    correlationId: string,
    ipAddress?: string,
  ): Promise<AuthTokensResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.db.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      [normalizedEmail],
    );
    if (existing.rowCount > 0) {
      throw new ConflictError('An account with this email already exists.');
    }

    const passwordHash = await hashPassword(input.password);
    const userId = `usr-${randomUUID().slice(0, 8)}`;
    const orgId = `org-${randomUUID().slice(0, 8)}`;
    const slugBase = input.organizationName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const orgSlug = `${slugBase || 'org'}-${randomUUID().slice(0, 4)}`;
    const initials = getInitials(input.fullName);
    const jobTitle =
      input.role === 'organization_owner'
        ? 'Organization Owner'
        : input.role === 'project_manager'
          ? 'Project Manager'
          : 'Team Member';

    const familyId = `fam-${randomUUID().slice(0, 8)}`;
    const refreshId = `rt-${randomUUID().slice(0, 8)}`;
    const refreshSecretToken = signRefreshToken({
      sub: userId,
      tokenId: refreshId,
      familyId,
      organizationId: orgId,
    });
    const refreshExpiresAt = new Date(
      Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000,
    ).toISOString();

    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO organizations (id, name, slug, plan, status)
         VALUES ($1, $2, $3, 'starter', 'active')`,
        [orgId, input.organizationName.trim(), orgSlug],
      );

      await tx.query(
        `INSERT INTO users (id, email, password_hash, full_name, job_title, avatar_initials)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, normalizedEmail, passwordHash, input.fullName.trim(), jobTitle, initials],
      );

      await tx.query(
        `INSERT INTO organization_memberships (id, organization_id, user_id, role, status)
         VALUES ($1, $2, $3, $4, 'active')`,
        [`mem-${randomUUID().slice(0, 8)}`, orgId, userId, input.role],
      );

      await tx.query(
        `INSERT INTO refresh_tokens (id, user_id, organization_id, token_hash, family_id, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [refreshId, userId, orgId, sha256(refreshSecretToken), familyId, refreshExpiresAt],
      );

      await this.auditService.record(
        {
          organizationId: orgId,
          actorUserId: userId,
          actorRole: input.role,
          action: 'auth.register',
          resourceType: 'user',
          resourceId: userId,
          outcome: 'allowed',
          ipAddress,
          correlationId,
        },
        tx,
      );
    });

    const accessToken = signAccessToken({
      sub: userId,
      email: normalizedEmail,
      role: input.role,
      organizationId: orgId,
      organizationName: input.organizationName.trim(),
    });

    return {
      accessToken,
      refreshToken: refreshSecretToken,
      expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
      user: {
        id: userId,
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        jobTitle,
        role: input.role,
        organizationId: orgId,
        organizationName: input.organizationName.trim(),
        avatarInitials: initials,
        emailNotifications: true,
        workflowDigest: true,
      },
    };
  }

  async login(
    input: { email: string; password: string },
    correlationId: string,
    ipAddress?: string,
  ): Promise<AuthTokensResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const res = await this.db.query<UserRow>(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.job_title, u.avatar_initials,
              u.email_notifications, u.workflow_digest,
              m.organization_id, o.name AS organization_name, m.role, m.status AS membership_status
       FROM users u
       JOIN organization_memberships m ON m.user_id = u.id
       JOIN organizations o ON o.id = m.organization_id
       WHERE u.email = $1
       LIMIT 1`,
      [normalizedEmail],
    );

    if (res.rowCount === 0) {
      await this.auditService.record({
        organizationId: 'unknown',
        actorUserId: 'anonymous',
        actorRole: 'anonymous',
        action: 'auth.login',
        resourceType: 'session',
        resourceId: normalizedEmail,
        outcome: 'denied',
        ipAddress,
        correlationId,
        details: { reason: 'user_not_found' },
      });
      throw new UnauthorizedError('Invalid email or password.');
    }

    const row = res.rows[0];
    const valid = await verifyPassword(input.password, row.password_hash);
    if (!valid) {
      await this.auditService.record({
        organizationId: row.organization_id,
        actorUserId: row.id,
        actorRole: row.role,
        action: 'auth.login',
        resourceType: 'session',
        resourceId: row.id,
        outcome: 'denied',
        ipAddress,
        correlationId,
        details: { reason: 'invalid_password' },
      });
      throw new UnauthorizedError('Invalid email or password.');
    }

    if (row.membership_status !== 'active') {
      throw new ForbiddenError('Your organization membership is suspended.');
    }

    const familyId = `fam-${generateOpaqueToken(8)}`;
    const refreshId = `rt-${randomUUID().slice(0, 8)}`;
    const refreshToken = signRefreshToken({
      sub: row.id,
      tokenId: refreshId,
      familyId,
      organizationId: row.organization_id,
    });
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000).toISOString();

    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO refresh_tokens (id, user_id, organization_id, token_hash, family_id, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [refreshId, row.id, row.organization_id, sha256(refreshToken), familyId, expiresAt],
      );
      await this.auditService.record(
        {
          organizationId: row.organization_id,
          actorUserId: row.id,
          actorRole: row.role,
          action: 'auth.login',
          resourceType: 'session',
          resourceId: row.id,
          outcome: 'allowed',
          ipAddress,
          correlationId,
        },
        tx,
      );
    });

    const accessToken = signAccessToken({
      sub: row.id,
      email: row.email,
      role: row.role,
      organizationId: row.organization_id,
      organizationName: row.organization_name,
    });

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
      user: {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        jobTitle: row.job_title,
        role: row.role,
        organizationId: row.organization_id,
        organizationName: row.organization_name,
        avatarInitials: row.avatar_initials,
        emailNotifications: row.email_notifications,
        workflowDigest: row.workflow_digest,
      },
    };
  }

  async refresh(refreshToken: string, correlationId: string): Promise<AuthTokensResponse> {
    let claims;
    try {
      claims = verifyRefreshToken(refreshToken);
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token.');
    }

    const tokenHash = sha256(refreshToken);
    const existingRes = await this.db.query<{
      id: string;
      user_id: string;
      organization_id: string;
      family_id: string;
      revoked_at: string | null;
      expires_at: string;
    }>(
      `SELECT id, user_id, organization_id, family_id, revoked_at, expires_at
       FROM refresh_tokens
       WHERE token_hash = $1`,
      [tokenHash],
    );

    if (existingRes.rowCount === 0) {
      throw new UnauthorizedError('Refresh token was not recognized.');
    }

    const stored = existingRes.rows[0];
    if (stored.revoked_at !== null) {
      // Token reuse detected: revoke entire family immediately
      await this.db.query(
        `UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL`,
        [stored.family_id],
      );
      await this.auditService.record({
        organizationId: stored.organization_id,
        actorUserId: stored.user_id,
        actorRole: 'unknown',
        action: 'auth.refresh_reuse_detected',
        resourceType: 'refresh_token',
        resourceId: stored.family_id,
        outcome: 'denied',
        correlationId,
      });
      throw new UnauthorizedError('Refresh token was already revoked. Please sign in again.');
    }

    if (new Date(stored.expires_at).getTime() <= Date.now()) {
      throw new UnauthorizedError('Refresh token has expired.');
    }

    const userRes = await this.db.query<UserRow>(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.job_title, u.avatar_initials,
              u.email_notifications, u.workflow_digest,
              m.organization_id, o.name AS organization_name, m.role, m.status AS membership_status
       FROM users u
       JOIN organization_memberships m ON m.user_id = u.id
       JOIN organizations o ON o.id = m.organization_id
       WHERE u.id = $1 AND m.organization_id = $2`,
      [stored.user_id, stored.organization_id],
    );

    if (userRes.rowCount === 0) {
      throw new UnauthorizedError('User membership not found.');
    }
    const row = userRes.rows[0];

    const newRefreshId = `rt-${randomUUID().slice(0, 8)}`;
    const newRefreshToken = signRefreshToken({
      sub: row.id,
      tokenId: newRefreshId,
      familyId: stored.family_id,
      organizationId: row.organization_id,
    });
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000).toISOString();

    await this.db.withTransaction(async (tx) => {
      await tx.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [stored.id]);
      await tx.query(
        `INSERT INTO refresh_tokens (id, user_id, organization_id, token_hash, family_id, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          newRefreshId,
          row.id,
          row.organization_id,
          sha256(newRefreshToken),
          stored.family_id,
          expiresAt,
        ],
      );
    });

    const accessToken = signAccessToken({
      sub: row.id,
      email: row.email,
      role: row.role,
      organizationId: row.organization_id,
      organizationName: row.organization_name,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
      user: {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        jobTitle: row.job_title,
        role: row.role,
        organizationId: row.organization_id,
        organizationName: row.organization_name,
        avatarInitials: row.avatar_initials,
        emailNotifications: row.email_notifications,
        workflowDigest: row.workflow_digest,
      },
    };
  }

  async logout(refreshToken: string | undefined, userId: string, orgId: string, correlationId: string) {
    if (refreshToken) {
      const tokenHash = sha256(refreshToken);
      const found = await this.db.query<{ family_id: string }>(
        'SELECT family_id FROM refresh_tokens WHERE token_hash = $1',
        [tokenHash],
      );
      if (found.rowCount > 0) {
        await this.db.query(
          'UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL',
          [found.rows[0].family_id],
        );
      }
    } else {
      await this.db.query(
        'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
        [userId],
      );
    }

    await this.auditService.record({
      organizationId: orgId,
      actorUserId: userId,
      actorRole: 'authenticated',
      action: 'auth.logout',
      resourceType: 'session',
      resourceId: userId,
      outcome: 'allowed',
      correlationId,
    });
  }

  async getMe(userId: string, organizationId: string) {
    const res = await this.db.query<UserRow>(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.job_title, u.avatar_initials,
              u.email_notifications, u.workflow_digest,
              m.organization_id, o.name AS organization_name, m.role, m.status AS membership_status
       FROM users u
       JOIN organization_memberships m ON m.user_id = u.id
       JOIN organizations o ON o.id = m.organization_id
       WHERE u.id = $1 AND m.organization_id = $2`,
      [userId, organizationId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundError('User profile not found.');
    }
    const row = res.rows[0];
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      jobTitle: row.job_title,
      role: row.role,
      organizationId: row.organization_id,
      organizationName: row.organization_name,
      avatarInitials: row.avatar_initials,
      emailNotifications: row.email_notifications,
      workflowDigest: row.workflow_digest,
    };
  }

  async updateProfile(
    userId: string,
    organizationId: string,
    input: {
      fullName: string;
      jobTitle: string;
      emailNotifications: boolean;
      workflowDigest: boolean;
    },
  ) {
    const initials = getInitials(input.fullName);
    await this.db.query(
      `UPDATE users
       SET full_name = $1, job_title = $2, avatar_initials = $3,
           email_notifications = $4, workflow_digest = $5, updated_at = NOW()
       WHERE id = $6`,
      [
        input.fullName.trim(),
        input.jobTitle.trim(),
        initials,
        input.emailNotifications,
        input.workflowDigest,
        userId,
      ],
    );
    return this.getMe(userId, organizationId);
  }
}
