import { randomUUID } from 'node:crypto';
import type { DbClient, DbQueryable } from '../db/client';

export interface AuditEntryInput {
  organizationId: string;
  actorUserId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: 'allowed' | 'denied' | 'error';
  ipAddress?: string;
  correlationId: string;
  details?: Record<string, unknown>;
}

export class AuditService {
  constructor(private readonly db: DbClient) {}

  async record(entry: AuditEntryInput, tx?: DbQueryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `INSERT INTO audit_logs
         (id, organization_id, actor_user_id, actor_role, action, resource_type, resource_id, outcome, ip_address, correlation_id, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        `AUD-${randomUUID().slice(0, 8)}`,
        entry.organizationId,
        entry.actorUserId,
        entry.actorRole,
        entry.action,
        entry.resourceType,
        entry.resourceId,
        entry.outcome,
        entry.ipAddress ?? 'unknown',
        entry.correlationId,
        JSON.stringify(entry.details ?? {}),
      ],
    );
  }

  async list(organizationId: string, limit = 50) {
    const res = await this.db.query(
      `SELECT id, organization_id, actor_user_id, actor_role, action, resource_type, resource_id, outcome, correlation_id, details, created_at
       FROM audit_logs
       WHERE organization_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [organizationId, limit],
    );
    return res.rows;
  }
}
