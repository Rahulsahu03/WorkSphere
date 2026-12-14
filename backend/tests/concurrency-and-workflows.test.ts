import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { PgMemDbClient, runMigrations } from '../src/db/client';
import { DEMO_PASSWORD_PLAINTEXT, seedDatabase } from '../src/db/seed';
import { WorkflowEngine } from '../src/modules/workflows/workflow.engine';
import { computeHmacSignature } from '../src/utils/crypto';

describe('Concurrency Control, Workflows, Attachments, Jobs & Webhooks', () => {
  const db = new PgMemDbClient();
  const { app, jobQueue } = createApp(db);

  beforeAll(async () => {
    await runMigrations(db);
    await seedDatabase(db);
  });

  afterAll(async () => {
    await db.close();
  });

  it('prevents silent overwrites on concurrent task updates (409 Conflict)', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'pm@acme.demo',
      password: DEMO_PASSWORD_PLAINTEXT,
    });
    const token = loginRes.body.accessToken as string;

    const getRes = await request(app)
      .get('/api/v1/tasks/TSK-405')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    const initialVersion = getRes.body.task.version as number;

    // First user updates with expected version
    const update1 = await request(app)
      .patch('/api/v1/tasks/TSK-405')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'in_progress', version: initialVersion });
    expect(update1.status).toBe(200);
    expect(update1.body.task.version).toBe(initialVersion + 1);

    // Second user attempts stale update with initialVersion
    const update2 = await request(app)
      .patch('/api/v1/tasks/TSK-405')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'done', version: initialVersion });
    expect(update2.status).toBe(409);
    expect(update2.body.error.code).toBe('CONFLICT');
  });

  it('executes workflow rules idempotently without duplicate notifications on retry', async () => {
    const engine = new WorkflowEngine(db);
    const eventPayload = {
      organizationId: 'org-acme',
      triggerEvent: 'task.status_changed',
      eventKey: 'TSK-405:retry-test-v1',
      entityId: 'TSK-405',
      taskStatus: 'in_review',
      priority: 'high',
      title: 'Define escalation thresholds',
    };

    const run1 = await engine.executeForEvent(eventPayload);
    expect(run1.executedRuleIds).toContain('WFL-02');

    // Simulated job retry with identical eventKey must deduplicate
    const run2 = await engine.executeForEvent(eventPayload);
    expect(run2.executedRuleIds).toHaveLength(0);
    expect(run2.deduplicatedRuleIds).toContain('WFL-02');

    const ntfs = await db.query(
      `SELECT id FROM notifications WHERE organization_id = 'org-acme' AND idempotency_key = 'wf-ntf:WFL-02:TSK-405:retry-test-v1'`,
    );
    expect(ntfs.rowCount).toBe(1);
  });

  it('moves failing jobs to dead_letter and supports requeue recovery', async () => {
    let shouldFail = true;
    jobQueue.registerHandler('test.flaky', async () => {
      if (shouldFail) throw new Error('Simulated downstream outage');
    });

    const enq = await jobQueue.enqueue({
      organizationId: 'org-acme',
      jobType: 'test.flaky',
      idempotencyKey: 'flaky-job-1',
      payload: {},
      maxAttempts: 2,
    });
    expect(enq.deduplicated).toBe(false);

    // Deduplicate same key
    const dup = await jobQueue.enqueue({
      organizationId: 'org-acme',
      jobType: 'test.flaky',
      idempotencyKey: 'flaky-job-1',
      payload: {},
    });
    expect(dup.deduplicated).toBe(true);

    await jobQueue.processPendingBatch(5); // attempt 1 -> retrying
    await jobQueue.processPendingBatch(5); // attempt 2 -> dead_letter

    const jobs = await jobQueue.listJobs('org-acme');
    const target = jobs.find((j) => j.id === enq.jobId);
    expect(target?.status).toBe('dead_letter');

    // Recover
    shouldFail = false;
    const requeued = await jobQueue.requeueDeadLetterJob('org-acme', enq.jobId);
    expect(requeued).toBe(true);
    await jobQueue.processPendingBatch(5);

    const afterRecovery = (await jobQueue.listJobs('org-acme')).find(
      (j) => j.id === enq.jobId,
    );
    expect(afterRecovery?.status).toBe('completed');
  });

  it('validates file attachment upload MIME types and enforces tenant download isolation', async () => {
    const pmLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'pm@acme.demo',
      password: DEMO_PASSWORD_PLAINTEXT,
    });
    const pmToken = pmLogin.body.accessToken as string;

    // Reject disallowed binary executable MIME
    const badUpload = await request(app)
      .post('/api/v1/tasks/TSK-401/attachments')
      .set('Authorization', `Bearer ${pmToken}`)
      .attach('file', Buffer.from('MZbad'), {
        filename: 'payload.exe',
        contentType: 'application/x-msdownload',
      });
    expect(badUpload.status).toBe(400);

    // Accept valid text attachment
    const goodUpload = await request(app)
      .post('/api/v1/tasks/TSK-401/attachments')
      .set('Authorization', `Bearer ${pmToken}`)
      .attach('file', Buffer.from('Failover trace ok'), {
        filename: 'trace.txt',
        contentType: 'text/plain',
      });
    expect(goodUpload.status).toBe(201);
    const attId = goodUpload.body.attachment.id as string;

    // Cross-tenant Nova user cannot download Acme's attachment
    const novaLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@nova.demo',
      password: DEMO_PASSWORD_PLAINTEXT,
    });
    const crossDownload = await request(app)
      .get(`/api/v1/attachments/${attId}/download`)
      .set('Authorization', `Bearer ${novaLogin.body.accessToken}`);
    expect(crossDownload.status).toBe(404);
  });

  it('verifies HMAC webhook signatures and prevents duplicate event processing', async () => {
    const body = {
      provider: 'billing',
      externalEventId: 'evt-sandbox-1001',
      eventType: 'invoice.paid',
      data: { plan: 'enterprise' },
    };
    const sig = computeHmacSignature(JSON.stringify(body), env.WEBHOOK_SIGNING_SECRET);

    const bad = await request(app)
      .post('/api/v1/webhooks/events')
      .set('X-Webhook-Signature', 'invalid')
      .send(body);
    expect(bad.status).toBe(401);

    const ok1 = await request(app)
      .post('/api/v1/webhooks/events')
      .set('X-Webhook-Signature', sig)
      .send(body);
    expect(ok1.status).toBe(202);
    expect(ok1.body.deduplicated).toBe(false);

    const ok2 = await request(app)
      .post('/api/v1/webhooks/events')
      .set('X-Webhook-Signature', sig)
      .send(body);
    expect(ok2.status).toBe(200);
    expect(ok2.body.deduplicated).toBe(true);
  });
});
