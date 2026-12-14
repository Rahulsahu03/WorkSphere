import { randomUUID } from 'node:crypto';
import type { DbClient, DbQueryable } from '../db/client';
import { logEvent } from '../utils/logger';

export type JobHandler = (payload: Record<string, unknown>, orgId: string) => Promise<void>;

export interface EnqueueJobInput {
  organizationId: string;
  jobType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}

export interface BackgroundJobRecord {
  id: string;
  organization_id: string;
  job_type: string;
  idempotency_key: string;
  payload_json: Record<string, unknown>;
  status: 'queued' | 'processing' | 'completed' | 'retrying' | 'dead_letter';
  attempts: number;
  max_attempts: number;
  last_error: string | null;
}

/**
 * Idempotent background job queue backed by PostgreSQL (`background_jobs`) with
 * retry + dead-letter handling (Assessment 07). Operates safely even when an
 * external Redis broker is unavailable or omitted.
 */
export class ResilientJobQueue {
  private handlers = new Map<string, JobHandler>();

  constructor(private readonly db: DbClient) {}

  registerHandler(jobType: string, handler: JobHandler): void {
    this.handlers.set(jobType, handler);
  }

  async enqueue(
    input: EnqueueJobInput,
    tx?: DbQueryable,
  ): Promise<{ jobId: string; deduplicated: boolean }> {
    const runner = tx ?? this.db;
    const existing = await runner.query<{ id: string }>(
      'SELECT id FROM background_jobs WHERE job_type = $1 AND idempotency_key = $2',
      [input.jobType, input.idempotencyKey],
    );
    if (existing.rowCount > 0) {
      return { jobId: existing.rows[0].id, deduplicated: true };
    }

    const id = `JOB-${randomUUID().slice(0, 8)}`;
    await runner.query(
      `INSERT INTO background_jobs (id, organization_id, job_type, idempotency_key, payload_json, status, attempts, max_attempts)
       VALUES ($1, $2, $3, $4, $5, 'queued', 0, $6)
       ON CONFLICT (job_type, idempotency_key) DO NOTHING`,
      [
        id,
        input.organizationId,
        input.jobType,
        input.idempotencyKey,
        JSON.stringify(input.payload),
        input.maxAttempts ?? 3,
      ],
    );
    return { jobId: id, deduplicated: false };
  }

  async processPendingBatch(limit = 10): Promise<{
    processed: number;
    completed: number;
    retrying: number;
    deadLettered: number;
  }> {
    const pending = await this.db.query<BackgroundJobRecord>(
      `SELECT id, organization_id, job_type, idempotency_key, payload_json, status, attempts, max_attempts, last_error
       FROM background_jobs
       WHERE status IN ('queued', 'retrying')
       ORDER BY created_at ASC
       LIMIT $1`,
      [limit],
    );

    let processed = 0;
    let completed = 0;
    let retrying = 0;
    let deadLettered = 0;

    for (const job of pending.rows) {
      processed += 1;
      const handler = this.handlers.get(job.job_type);
      if (!handler) {
        await this.markFailure(job, `No handler registered for job type '${job.job_type}'`);
        if (job.attempts + 1 >= job.max_attempts) deadLettered += 1;
        else retrying += 1;
        continue;
      }

      await this.db.query(
        `UPDATE background_jobs SET status = 'processing', updated_at = NOW() WHERE id = $1`,
        [job.id],
      );

      try {
        const payload =
          typeof job.payload_json === 'string'
            ? (JSON.parse(job.payload_json) as Record<string, unknown>)
            : (job.payload_json ?? {});
        await handler(payload, job.organization_id);
        await this.db.query(
          `UPDATE background_jobs
           SET status = 'completed', attempts = attempts + 1, last_error = NULL, updated_at = NOW()
           WHERE id = $1`,
          [job.id],
        );
        completed += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Job execution error';
        const outcome = await this.markFailure(job, msg);
        if (outcome === 'dead_letter') deadLettered += 1;
        else retrying += 1;
      }
    }

    return { processed, completed, retrying, deadLettered };
  }

  async requeueDeadLetterJob(organizationId: string, jobId: string): Promise<boolean> {
    const res = await this.db.query(
      `UPDATE background_jobs
       SET status = 'queued', attempts = 0, last_error = NULL, updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 AND status = 'dead_letter'
       RETURNING id`,
      [jobId, organizationId],
    );
    return res.rowCount > 0;
  }

  async listJobs(organizationId: string): Promise<BackgroundJobRecord[]> {
    const res = await this.db.query<BackgroundJobRecord>(
      `SELECT id, organization_id, job_type, idempotency_key, payload_json, status, attempts, max_attempts, last_error
       FROM background_jobs
       WHERE organization_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [organizationId],
    );
    return res.rows;
  }

  private async markFailure(
    job: BackgroundJobRecord,
    errorMessage: string,
  ): Promise<'retrying' | 'dead_letter'> {
    const nextAttempts = job.attempts + 1;
    const nextStatus = nextAttempts >= job.max_attempts ? 'dead_letter' : 'retrying';

    await this.db.query(
      `UPDATE background_jobs
       SET status = $1, attempts = $2, last_error = $3, updated_at = NOW()
       WHERE id = $4`,
      [nextStatus, nextAttempts, errorMessage.slice(0, 500), job.id],
    );

    logEvent('warn', 'background_job_failed', {
      jobId: job.id,
      jobType: job.job_type,
      attempts: nextAttempts,
      status: nextStatus,
      error: errorMessage,
    });

    return nextStatus;
  }
}
