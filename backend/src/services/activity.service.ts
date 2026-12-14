import { randomUUID } from 'node:crypto';
import type { DbClient, DbQueryable } from '../db/client';

export interface ActivityEventInput {
  organizationId: string;
  entityType: string;
  entityId: string;
  actorUserId: string;
  actorName: string;
  action: string;
  metadata?: Record<string, unknown>;
  correlationId: string;
}

export class ActivityService {
  constructor(private readonly db: DbClient) {}

  async record(event: ActivityEventInput, tx?: DbQueryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `INSERT INTO activity_events
         (id, organization_id, entity_type, entity_id, actor_user_id, actor_name, action, metadata, correlation_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        `ACT-${randomUUID().slice(0, 8)}`,
        event.organizationId,
        event.entityType,
        event.entityId,
        event.actorUserId,
        event.actorName,
        event.action,
        JSON.stringify(event.metadata ?? {}),
        event.correlationId,
      ],
    );
  }

  async list(organizationId: string, entityId?: string, limit = 50) {
    if (entityId) {
      const res = await this.db.query(
        `SELECT id, organization_id, entity_type, entity_id, actor_user_id, actor_name, action, metadata, correlation_id, created_at
         FROM activity_events
         WHERE organization_id = $1 AND entity_id = $2
         ORDER BY created_at DESC
         LIMIT $3`,
        [organizationId, entityId, limit],
      );
      return res.rows;
    }
    const res = await this.db.query(
      `SELECT id, organization_id, entity_type, entity_id, actor_user_id, actor_name, action, metadata, correlation_id, created_at
       FROM activity_events
       WHERE organization_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [organizationId, limit],
    );
    return res.rows;
  }
}
