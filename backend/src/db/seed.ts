import { randomUUID } from 'node:crypto';
import type { DbClient } from './client';
import { hashPassword, sha256 } from '../utils/crypto';
import { computeDeterministicEmbedding } from '../utils/embeddings';

export const DEMO_PASSWORD_PLAINTEXT = 'WorkSphere#2026';

export async function seedDatabase(db: DbClient): Promise<void> {
  const existingOrg = await db.query<{ id: string }>(
    'SELECT id FROM organizations WHERE id = $1',
    ['org-acme'],
  );
  if (existingOrg.rowCount > 0) {
    return;
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD_PLAINTEXT);

  await db.withTransaction(async (tx) => {
    // 1. Organizations
    const orgs = [
      ['platform-global', 'WorkSphere Platform Ops', 'platform-ops', 'enterprise', 'active'],
      ['org-acme', 'Acme Cloud Corp', 'acme-cloud', 'enterprise', 'active'],
      ['org-nova', 'Nova FinTech Labs', 'nova-fintech', 'growth', 'active'],
      ['org-helios', 'Helios Health Systems', 'helios-health', 'starter', 'trial'],
    ];
    for (const [id, name, slug, plan, status] of orgs) {
      await tx.query(
        `INSERT INTO organizations (id, name, slug, plan, status)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
        [id, name, slug, plan, status],
      );
    }

    // 2. Users + Memberships
    const users = [
      {
        id: 'usr-pa-01',
        email: 'admin@worksphere.demo',
        fullName: 'Elena Vance',
        jobTitle: 'Principal Platform Administrator',
        initials: 'EV',
        isPlatformAdmin: true,
        orgId: 'platform-global',
        role: 'platform_admin',
      },
      {
        id: 'usr-oo-01',
        email: 'owner@acme.demo',
        fullName: 'Marcus Chen',
        jobTitle: 'VP of Engineering & Org Owner',
        initials: 'MC',
        isPlatformAdmin: false,
        orgId: 'org-acme',
        role: 'organization_owner',
      },
      {
        id: 'usr-pm-01',
        email: 'pm@acme.demo',
        fullName: 'Priya Nair',
        jobTitle: 'Senior Technical Project Manager',
        initials: 'PN',
        isPlatformAdmin: false,
        orgId: 'org-acme',
        role: 'project_manager',
      },
      {
        id: 'usr-tm-01',
        email: 'member@acme.demo',
        fullName: 'Liam O’Connor',
        jobTitle: 'Staff Full-Stack Engineer',
        initials: 'LO',
        isPlatformAdmin: false,
        orgId: 'org-acme',
        role: 'team_member',
      },
      {
        id: 'usr-oo-02',
        email: 'owner@nova.demo',
        fullName: 'Sophia Patel',
        jobTitle: 'Head of Product Operations',
        initials: 'SP',
        isPlatformAdmin: false,
        orgId: 'org-nova',
        role: 'organization_owner',
      },
    ];

    for (const u of users) {
      await tx.query(
        `INSERT INTO users (id, email, password_hash, full_name, job_title, avatar_initials, is_platform_admin)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
        [u.id, u.email, passwordHash, u.fullName, u.jobTitle, u.initials, u.isPlatformAdmin],
      );
      await tx.query(
        `INSERT INTO organization_memberships (id, organization_id, user_id, role, status)
         VALUES ($1, $2, $3, $4, 'active') ON CONFLICT DO NOTHING`,
        [`mem-${u.id}`, u.orgId, u.id, u.role],
      );
    }

    // 3. Teams
    await tx.query(
      `INSERT INTO teams (id, organization_id, name, description)
       VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      ['team-acme-core', 'org-acme', 'Core Platform Squad', 'Cloud infrastructure, RBAC, and reliability delivery'],
    );
    await tx.query(
      `INSERT INTO team_memberships (id, organization_id, team_id, user_id)
       VALUES ('tm-1', 'org-acme', 'team-acme-core', 'usr-pm-01'),
              ('tm-2', 'org-acme', 'team-acme-core', 'usr-tm-01')
       ON CONFLICT DO NOTHING`,
    );

    // 4. Projects
    const projects = [
      {
        id: 'PRJ-101',
        orgId: 'org-acme',
        code: 'CLD-MIG',
        name: 'Q4 Multi-Region Cloud Migration',
        description:
          'Migrate core customer workloads from single-region cluster to active-active multi-region topology with zero downtime.',
        status: 'active',
        progress: 72,
        ownerUserId: 'usr-pm-01',
        ownerName: 'Priya Nair',
        dueDate: '2026-12-28',
        tags: ['Infrastructure', 'Reliability', 'Q4'],
      },
      {
        id: 'PRJ-102',
        orgId: 'org-acme',
        code: 'SEC-RBAC',
        name: 'Tenant RBAC & Audit Compliance',
        description:
          'Standardize tenant-scoped permission policies, role boundary checks, and immutable audit event streams across Acme services.',
        status: 'at_risk',
        progress: 48,
        ownerUserId: 'usr-oo-01',
        ownerName: 'Marcus Chen',
        dueDate: '2026-12-19',
        tags: ['Security', 'Compliance'],
      },
      {
        id: 'PRJ-103',
        orgId: 'org-acme',
        code: 'WFL-AUTO',
        name: 'Automated Sprint Triage Rules',
        description:
          'Configure SLA escalation triggers, stale-task reminders, and automated milestone rollup notifications for engineering squads.',
        status: 'planning',
        progress: 20,
        ownerUserId: 'usr-pm-01',
        ownerName: 'Priya Nair',
        dueDate: '2027-01-22',
        tags: ['Automation', 'Workflow'],
      },
      {
        id: 'PRJ-104',
        orgId: 'org-acme',
        code: 'PRT-V2',
        name: 'Customer Portal Refresh',
        description:
          'Redesign client onboarding dashboard with accessible navigation, self-serve status tracking, and responsive layout primitives.',
        status: 'completed',
        progress: 100,
        ownerUserId: 'usr-tm-01',
        ownerName: 'Liam O’Connor',
        dueDate: '2026-11-30',
        tags: ['Frontend', 'Design System'],
      },
      {
        id: 'PRJ-201',
        orgId: 'org-nova',
        code: 'NOV-PAY',
        name: 'Nova Instant Settlement Ledger',
        description:
          'Private Nova FinTech project: real-time ledger reconciliation and settlement webhooks.',
        status: 'active',
        progress: 64,
        ownerUserId: 'usr-oo-02',
        ownerName: 'Sophia Patel',
        dueDate: '2027-01-15',
        tags: ['FinTech', 'Ledger'],
      },
    ];

    for (const p of projects) {
      await tx.query(
        `INSERT INTO projects (id, organization_id, code, name, description, status, progress, owner_user_id, owner_name, due_date, tags)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ON CONFLICT (id) DO NOTHING`,
        [
          p.id,
          p.orgId,
          p.code,
          p.name,
          p.description,
          p.status,
          p.progress,
          p.ownerUserId,
          p.ownerName,
          p.dueDate,
          JSON.stringify(p.tags),
        ],
      );

      // Seed AI retrieval chunk for each project
      const chunkText = `${p.code} ${p.name}: ${p.description} Status: ${p.status}. Progress: ${p.progress}%.`;
      await tx.query(
        `INSERT INTO ai_document_chunks (id, organization_id, source_type, source_id, access_scope, title, content, content_hash, embedding_version, embedding_json)
         VALUES ($1, $2, 'project', $3, 'organization', $4, $5, $6, 'v1-bow64', $7) ON CONFLICT DO NOTHING`,
        [
          `chk-proj-${p.id}`,
          p.orgId,
          p.id,
          `${p.code}: ${p.name}`,
          chunkText,
          sha256(chunkText),
          JSON.stringify(computeDeterministicEmbedding(chunkText)),
        ],
      );
    }

    // 5. Milestones
    const milestones = [
      ['MS-101', 'org-acme', 'PRJ-101', 'Multi-region DNS & Failover Cutover', 'completed', '2026-12-01'],
      ['MS-102', 'org-acme', 'PRJ-101', 'Load-Tested Read Replicas', 'in_progress', '2026-12-20'],
      ['MS-103', 'org-acme', 'PRJ-102', 'RBAC Policy Matrix Signoff', 'pending', '2026-12-19'],
      ['MS-201', 'org-nova', 'PRJ-201', 'PCI Key Rotation Milestone', 'in_progress', '2027-01-10'],
    ];
    for (const [id, orgId, projectId, title, status, dueDate] of milestones) {
      await tx.query(
        `INSERT INTO milestones (id, organization_id, project_id, title, status, due_date)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING`,
        [id, orgId, projectId, title, status, dueDate],
      );
    }

    // 6. Tasks
    const tasks = [
      {
        id: 'TSK-401',
        orgId: 'org-acme',
        projectId: 'PRJ-101',
        title: 'Validate read-replica failover latency under load',
        description:
          'Run synthetic traffic benchmarks across us-east and eu-central clusters and record p95 failover timing.',
        status: 'in_progress',
        priority: 'urgent',
        assigneeId: 'usr-tm-01',
        assigneeName: 'Liam O’Connor',
        dueDate: '2026-12-16',
      },
      {
        id: 'TSK-402',
        orgId: 'org-acme',
        projectId: 'PRJ-102',
        title: 'Audit cross-tenant query guardrails on reporting views',
        description:
          'Verify every reporting filter enforces organizationId scoping before exposing analytics cards.',
        status: 'in_review',
        priority: 'high',
        assigneeId: 'usr-tm-01',
        assigneeName: 'Liam O’Connor',
        dueDate: '2026-12-10',
      },
      {
        id: 'TSK-403',
        orgId: 'org-acme',
        projectId: 'PRJ-102',
        title: 'Document role permission matrix for org owners',
        description:
          'Publish clear guidance covering Organization Owner, Project Manager, and Team Member capabilities.',
        status: 'todo',
        priority: 'high',
        assigneeId: 'usr-pm-01',
        assigneeName: 'Priya Nair',
        dueDate: '2026-12-11',
      },
      {
        id: 'TSK-404',
        orgId: 'org-acme',
        projectId: 'PRJ-101',
        title: 'Update DNS health check thresholds in staging',
        description:
          'Lower health probe interval to 15s and confirm alert routing to on-call Slack channel.',
        status: 'done',
        priority: 'medium',
        assigneeId: 'usr-tm-01',
        assigneeName: 'Liam O’Connor',
        dueDate: '2026-12-08',
      },
      {
        id: 'TSK-405',
        orgId: 'org-acme',
        projectId: 'PRJ-103',
        title: 'Define escalation thresholds for overdue high-priority tasks',
        description:
          'Specify 24h warning and 48h manager escalation triggers for high and urgent sprint tasks.',
        status: 'todo',
        priority: 'medium',
        assigneeId: 'usr-pm-01',
        assigneeName: 'Priya Nair',
        dueDate: '2026-12-22',
      },
      {
        id: 'TSK-901',
        orgId: 'org-nova',
        projectId: 'PRJ-201',
        title: 'Nova confidential PCI key rotation checklist',
        description: 'Tenant-private task belonging strictly to Nova FinTech Labs.',
        status: 'in_progress',
        priority: 'urgent',
        assigneeId: 'usr-oo-02',
        assigneeName: 'Sophia Patel',
        dueDate: '2026-12-18',
      },
    ];

    for (const t of tasks) {
      await tx.query(
        `INSERT INTO tasks (id, organization_id, project_id, title, description, status, priority, assignee_user_id, assignee_name, due_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (id) DO NOTHING`,
        [
          t.id,
          t.orgId,
          t.projectId,
          t.title,
          t.description,
          t.status,
          t.priority,
          t.assigneeId,
          t.assigneeName,
          t.dueDate,
        ],
      );

      const chunkText = `Task ${t.id} (${t.title}): ${t.description} Status: ${t.status}. Priority: ${t.priority}. Assignee: ${t.assigneeName}. Due: ${t.dueDate}.`;
      await tx.query(
        `INSERT INTO ai_document_chunks (id, organization_id, source_type, source_id, access_scope, title, content, content_hash, embedding_version, embedding_json)
         VALUES ($1, $2, 'task', $3, 'organization', $4, $5, $6, 'v1-bow64', $7) ON CONFLICT DO NOTHING`,
        [
          `chk-task-${t.id}`,
          t.orgId,
          t.id,
          `${t.id}: ${t.title}`,
          chunkText,
          sha256(chunkText),
          JSON.stringify(computeDeterministicEmbedding(chunkText)),
        ],
      );
    }

    // 7. Subtasks & Comments
    await tx.query(
      `INSERT INTO subtasks (id, organization_id, task_id, title, completed)
       VALUES ('SUB-1', 'org-acme', 'TSK-401', 'Verify eu-central replica lag < 150ms', true),
              ('SUB-2', 'org-acme', 'TSK-401', 'Capture p95 failover trace log', false)
       ON CONFLICT DO NOTHING`,
    );
    await tx.query(
      `INSERT INTO comments (id, organization_id, task_id, project_id, author_user_id, author_name, body)
       VALUES ('CMT-1', 'org-acme', 'TSK-402', 'PRJ-102', 'usr-pm-01', 'Priya Nair', 'Please double-check Nova isolation tests before closing.')
       ON CONFLICT DO NOTHING`,
    );

    // 8. Workflow Rules
    const rules = [
      {
        id: 'WFL-01',
        orgId: 'org-acme',
        name: 'Escalate overdue urgent tasks',
        triggerEvent: 'task.overdue',
        condition: { priorityIn: ['urgent', 'high'] },
        actionType: 'notify_manager',
        actionConfig: { message: 'Escalated high/urgent overdue task' },
        enabled: true,
        executions: 14,
      },
      {
        id: 'WFL-02',
        orgId: 'org-acme',
        name: 'Auto-notify reviewer on In Review',
        triggerEvent: 'task.status_changed',
        condition: { toStatus: 'in_review' },
        actionType: 'notify_manager',
        actionConfig: { message: 'Task moved to In Review and awaits peer review' },
        enabled: true,
        executions: 27,
      },
      {
        id: 'WFL-03',
        orgId: 'org-acme',
        name: 'Log task assignment activity',
        triggerEvent: 'task.assigned',
        condition: {},
        actionType: 'record_activity',
        actionConfig: { note: 'Automated assignment log' },
        enabled: false,
        executions: 0,
      },
    ];

    for (const r of rules) {
      await tx.query(
        `INSERT INTO workflow_rules (id, organization_id, name, trigger_event, condition_json, action_type, action_config, enabled, executions_count, created_by_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'usr-pm-01') ON CONFLICT (id) DO NOTHING`,
        [
          r.id,
          r.orgId,
          r.name,
          r.triggerEvent,
          JSON.stringify(r.condition),
          r.actionType,
          JSON.stringify(r.actionConfig),
          r.enabled,
          r.executions,
        ],
      );
    }

    // 9. Notifications & Activity
    await tx.query(
      `INSERT INTO notifications (id, organization_id, user_id, idempotency_key, title, message, severity)
       VALUES ('NTF-01', 'org-acme', NULL, 'seed-ntf-01', '2 tasks overdue in Tenant RBAC & Audit Compliance', 'TSK-402 and TSK-403 passed their scheduled target date.', 'warning'),
              ('NTF-02', 'org-acme', NULL, 'seed-ntf-02', 'Milestone 1 completed', 'Q4 Multi-Region Cloud Migration reached 72% completion.', 'success')
       ON CONFLICT DO NOTHING`,
    );

    await tx.query(
      `INSERT INTO activity_events (id, organization_id, entity_type, entity_id, actor_user_id, actor_name, action, metadata, correlation_id)
       VALUES ($1, 'org-acme', 'project', 'PRJ-101', 'usr-pm-01', 'Priya Nair', 'project.seeded', '{}', 'seed-init')
       ON CONFLICT DO NOTHING`,
      [randomUUID()],
    );
  });
}
