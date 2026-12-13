import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DashboardShell } from '@/components/navigation/dashboard-shell';
import { getSeedUserByRole, renderWithProviders } from './test-utils';

describe('Role-specific navigation layouts', () => {
  it('renders Platform Administrator navigation items', () => {
    renderWithProviders(
      <DashboardShell role="platform_admin">
        <div>Platform content</div>
      </DashboardShell>,
      { user: getSeedUserByRole('platform_admin') },
    );

    expect(screen.getByText('Platform Overview')).toBeInTheDocument();
    expect(screen.getByText('Tenant Organizations')).toBeInTheDocument();
    expect(screen.getByText('Security & Audit')).toBeInTheDocument();
    expect(screen.queryByText('Workflow Rules')).not.toBeInTheDocument();
  });

  it('renders Organization Owner navigation items', () => {
    renderWithProviders(
      <DashboardShell role="organization_owner">
        <div>Org content</div>
      </DashboardShell>,
      { user: getSeedUserByRole('organization_owner') },
    );

    expect(screen.getByText('Executive Overview')).toBeInTheDocument();
    expect(screen.getByText('Teams & Access')).toBeInTheDocument();
    expect(screen.getByText('Projects')).toBeInTheDocument();
    expect(screen.queryByText('Tenant Organizations')).not.toBeInTheDocument();
  });

  it('renders Project Manager navigation items', () => {
    renderWithProviders(
      <DashboardShell role="project_manager">
        <div>PM content</div>
      </DashboardShell>,
      { user: getSeedUserByRole('project_manager') },
    );

    expect(screen.getByText('Delivery Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Managed Projects')).toBeInTheDocument();
    expect(screen.getByText('Workflow Rules')).toBeInTheDocument();
  });

  it('renders Team Member navigation items', () => {
    renderWithProviders(
      <DashboardShell role="team_member">
        <div>Member content</div>
      </DashboardShell>,
      { user: getSeedUserByRole('team_member') },
    );

    expect(screen.getByText('My Workspace')).toBeInTheDocument();
    expect(screen.getByText('My Tasks')).toBeInTheDocument();
    expect(screen.getByText('Assigned Projects')).toBeInTheDocument();
    expect(screen.queryByText('Workflow Rules')).not.toBeInTheDocument();
  });

  it('opens and closes accessible mobile navigation drawer via Escape key', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DashboardShell role="organization_owner">
        <div>Org content</div>
      </DashboardShell>,
      { user: getSeedUserByRole('organization_owner') },
    );

    await user.click(screen.getByRole('button', { name: /Open navigation menu/i }));
    expect(
      screen.getByRole('dialog', { name: /Mobile navigation menu/i }),
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: /Mobile navigation menu/i }),
    ).not.toBeInTheDocument();
  });
});
