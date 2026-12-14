import { randomUUID } from 'node:crypto';
import type { DbClient } from '../../db/client';

export interface WorkflowTriggerPayload {
  organizationId: string;
  triggerEvent: string;
  eventKey: string;
  entityId: string;
  taskStatus?: string;
  priority?: string;
  title?: string;
  actorName?: string;
}

interface WorkflowRuleRow {
  id: string;
  organization_id: string;
  name: string;
  trigger_event: string;
  condition_json: Record<string, unknown> | string;
  action_type: string;
  action_config: Record<string, unknown> | string;
  enabled: boolean;
}

function parseJsonField(val: unknown): Record<string, unknown> {
  if (!val) return {};
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return val as Record<string, unknown>;
}

function matchesCondition(
  condition: Record<string, unknown>,
  payload: WorkflowTriggerPayload,
): boolean {
  if (condition.toStatus && payload.taskStatus !== condition.toStatus) {
    return false;
  }
  if (Array.isArray(condition.priorityIn) && payload.priority) {
    if (!condition.priorityIn.includes(payload.priority)) {
      return false;
    }
  }
  return true;
}

/**
 * Idempotent Workflow Automation Engine.
 * Guarantees duplicate job retries do NOT create duplicate workflow executions
 * or duplicate notifications using unique idempotency keys.
 */
export class WorkflowEngine {
  constructor(private readonly db: DbClient) {}

  async executeForEvent(payload: WorkflowTriggerPayload): Promise<{
    executedRuleIds: string[];
    deduplicatedRuleIds: string[];
  }> {
    const rulesRes = await this.db.query<WorkflowRuleRow>(
      `SELECT id, organization_id, name, trigger_event, condition_json, action_type, action_config, enabled
       FROM workflow_rules
       WHERE organization_id = $1 AND trigger_event = $2 AND enabled = TRUE`,
      [payload.organizationId, payload.triggerEvent],
    );

    const executedRuleIds: string[] = [];
    const deduplicatedRuleIds: string[] = [];

    for (const rule of rulesRes.rows) {
      const condition = parseJsonField(rule.condition_json);
      if (!matchesCondition(condition, payload)) {
        continue;
      }

      const idempotencyKey = `${rule.id}:${payload.eventKey}`;

      const outcome = await this.db.withTransaction(async (tx) => {
        const existing = await tx.query<{ id: string }>(
          `SELECT id FROM workflow_executions
           WHERE organization_id = $1 AND idempotency_key = $2`,
          [payload.organizationId, idempotencyKey],
        );

        if (existing.rowCount > 0) {
          return 'deduplicated' as const;
        }

        const actionConfig = parseJsonField(rule.action_config);
        const execId = `WFX-${randomUUID().slice(0, 8)}`;

        await tx.query(
          `INSERT INTO workflow_executions (id, organization_id, workflow_rule_id, idempotency_key, status, payload_json)
           VALUES ($1, $2, $3, $4, 'completed', $5)`,
          [
            execId,
            payload.organizationId,
            rule.id,
            idempotencyKey,
            JSON.stringify(payload),
          ],
        );

        await tx.query(
          `UPDATE workflow_rules SET executions_count = executions_count + 1 WHERE id = $1`,
          [rule.id],
        );

        if (rule.action_type === 'notify_manager' || rule.action_type === 'notify_org') {
          const notifMessage =
            typeof actionConfig.message === 'string'
              ? `${actionConfig.message}: ${payload.title ?? payload.entityId}`
              : `Workflow '${rule.name}' triggered for ${payload.entityId}`;

          await tx.query(
            `INSERT INTO notifications (id, organization_id, user_id, idempotency_key, title, message, severity)
             VALUES ($1, $2, NULL, $3, $4, $5, 'info')
             ON CONFLICT (organization_id, idempotency_key) DO NOTHING`,
            [
              `NTF-${randomUUID().slice(0, 8)}`,
              payload.organizationId,
              `wf-ntf:${idempotencyKey}`,
              `Workflow: ${rule.name}`,
              notifMessage,
            ],
          );
        }

        await tx.query(
          `INSERT INTO activity_events (id, organization_id, entity_type, entity_id, actor_user_id, actor_name, action, metadata, correlation_id)
           VALUES ($1, $2, 'workflow_rule', $3, 'system-workflow', 'Workflow Engine', 'workflow.executed', $4, $5)`,
          [
            `ACT-${randomUUID().slice(0, 8)}`,
            payload.organizationId,
            rule.id,
            JSON.stringify({ entityId: payload.entityId, trigger: payload.triggerEvent }),
            idempotencyKey,
          ],
        );

        return 'executed' as const;
      });

      if (outcome === 'deduplicated') {
        deduplicatedRuleIds.push(rule.id);
      } else {
        executedRuleIds.push(rule.id);
      }
    }

    return { executedRuleIds, deduplicatedRuleIds };
  }
}
