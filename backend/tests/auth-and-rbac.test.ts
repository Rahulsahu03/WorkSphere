import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { PgMemDbClient, runMigrations } from '../src/db/client';
import { DEMO_PASSWORD_PLAINTEXT, seedDatabase } from '../src/db/seed';

describe('Backend Auth, Refresh Rotation, RBAC & Multi-Tenant Isolation', () => {
  const db = new PgMemDbClient();
  const { app } = createApp(db);

  beforeAll(async () => {
    await runMigrations(db);
    await seedDatabase(db);
  });

  afterAll(async () => {
    await db.close();
  });

  it('registers a new organization, logs in, rotates refresh token, and blocks reuse', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Ariana Brooks',
      email: 'ariana@vertex.demo',
      organizationName: 'Vertex Labs',
      role: 'organization_owner',
      password: 'StrongPassword#1',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.accessToken).toBeTruthy();
    expect(regRes.body.refreshToken).toBeTruthy();
    expect(regRes.body.user.organizationName).toBe('Vertex Labs');

    // Login
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'ariana@vertex.demo',
      password: 'StrongPassword#1',
    });
    expect(loginRes.status).toBe(200);
    const firstRefresh = loginRes.body.refreshToken as string;

    // Refresh rotation
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.refreshToken).not.toBe(firstRefresh);

    // Reusing old refresh token must fail & revoke family
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(reuseRes.status).toBe(401);
  });

  it('enforces server-side RBAC for protected operations', async () => {
    const memberLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'member@acme.demo',
      password: DEMO_PASSWORD_PLAINTEXT,
    });
    expect(memberLogin.status).toBe(200);
    const memberToken = memberLogin.body.accessToken as string;

    // Team member cannot create projects
    const createProjRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        name: 'Unauthorized Project',
        code: 'UNAUTH',
        description: 'Should be rejected by requireRole middleware.',
        dueDate: '2027-02-01',
      });
    expect(createProjRes.status).toBe(403);

    // Team member cannot read audit logs
    const auditRes = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(auditRes.status).toBe(403);
  });

  it('prevents cross-tenant access between Nova FinTech and Acme Cloud Corp', async () => {
    const novaLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@nova.demo',
      password: DEMO_PASSWORD_PLAINTEXT,
    });
    expect(novaLogin.status).toBe(200);
    const novaToken = novaLogin.body.accessToken as string;

    // Nova owner lists projects -> only sees Nova's PRJ-201, never Acme's PRJ-101
    const projectsRes = await request(app)
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${novaToken}`);
    expect(projectsRes.status).toBe(200);
    const ids = projectsRes.body.projects.map((p: { id: string }) => p.id);
    expect(ids).toContain('PRJ-201');
    expect(ids).not.toContain('PRJ-101');

    // Direct access to Acme task TSK-401 must return 404 (isolated)
    const acmeTaskRes = await request(app)
      .get('/api/v1/tasks/TSK-401')
      .set('Authorization', `Bearer ${novaToken}`);
    expect(acmeTaskRes.status).toBe(404);
  });
});
