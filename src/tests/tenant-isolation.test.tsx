import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OrganizationTeamView } from '@/features/dashboard/organization-team-view';
import { ProjectManagerWorkflowsView } from '@/features/dashboard/project-manager-workflows-view';
import { MockAuthAdapter } from '@/services/auth/mock-auth-adapter';
import { projectService } from '@/services/projects/mock-project-adapter';
import { taskService } from '@/services/tasks/mock-task-adapter';
import type { UserSession } from '@/types/auth';
import { renderWithProviders } from './test-utils';

const CUSTOM_TENANT_OWNER: UserSession = {
  id: 'usr-custom-1',
  email: 'owner@vertex.demo',
  fullName: 'Jordan Vance',
  jobTitle: 'Organization Owner',
  role: 'organization_owner',
  organizationId: 'org-vertex-unique',
  organizationName: 'Vertex Dynamics',
  avatarInitials: 'JV',
  emailNotifications: true,
  workflowDigest: true,
};

describe('Multi-tenant isolation across mock adapters and UI views', () => {
  it('assigns a unique organizationId when registering a tenant with a colliding name', async () => {
    const adapter = new MockAuthAdapter();
    const session = await adapter.register({
      fullName: 'Samira Ali',
      email: 'samira@acme-clone.demo',
      organizationName: 'Acme',
      role: 'organization_owner',
      password: 'password123',
    });

    expect(session.organizationId).not.toBe('org-acme');
    expect(session.organizationId.startsWith('org-acme-')).toBe(true);
  });

  it('scopes projects and tasks strictly to the requested organizationId', async () => {
    const novaProjects = await projectService.listProjects({
      organizationId: 'org-nova',
    });
    const novaTasks = await taskService.listTasks({
      organizationId: 'org-nova',
    });

    expect(novaProjects.every((p) => p.organizationId === 'org-nova')).toBe(true);
    expect(novaTasks.every((t) => t.organizationId === 'org-nova')).toBe(true);
    expect(novaProjects.some((p) => p.id === 'PRJ-101')).toBe(false);
  });

  it('does not expose Acme team members or workflow rules to another organization', () => {
    renderWithProviders(<OrganizationTeamView />, {
      user: CUSTOM_TENANT_OWNER,
    });

    expect(screen.getByText('Jordan Vance')).toBeInTheDocument();
    expect(screen.queryByText('Marcus Chen')).not.toBeInTheDocument();

    renderWithProviders(<ProjectManagerWorkflowsView />, {
      user: { ...CUSTOM_TENANT_OWNER, role: 'project_manager' },
    });

    expect(screen.getByText('No workflow rules configured')).toBeInTheDocument();
    expect(
      screen.queryByText('Escalate overdue urgent tasks'),
    ).not.toBeInTheDocument();
  });
});
