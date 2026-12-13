import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RoleGuard } from '@/components/common/role-guard';
import { AuthProvider } from '@/providers/auth-provider';
import { getSeedUserByRole, renderWithProviders } from './test-utils';

describe('Protected frontend routes (RoleGuard)', () => {
  it('shows sign-in prompt when user is unauthenticated', async () => {
    render(
      <AuthProvider>
        <RoleGuard allowedRoles={['project_manager']}>
          <div>Protected Manager View</div>
        </RoleGuard>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Sign in required')).toBeInTheDocument();
    });
    expect(screen.queryByText('Protected Manager View')).not.toBeInTheDocument();
  });

  it('shows unauthorized state when signed-in role does not match allowedRoles', () => {
    renderWithProviders(
      <RoleGuard allowedRoles={['platform_admin']}>
        <div>Platform Secret Panel</div>
      </RoleGuard>,
      { user: getSeedUserByRole('team_member') },
    );

    expect(screen.getByText('Unauthorized Workspace Access')).toBeInTheDocument();
    expect(screen.getByText(/Platform Administrator/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Return to Allowed Dashboard/i })).toHaveAttribute(
      'href',
      '/member',
    );
    expect(screen.queryByText('Platform Secret Panel')).not.toBeInTheDocument();
  });

  it('renders protected children when role is authorized', () => {
    renderWithProviders(
      <RoleGuard allowedRoles={['organization_owner']}>
        <div>Authorized Org Dashboard</div>
      </RoleGuard>,
      { user: getSeedUserByRole('organization_owner') },
    );

    expect(screen.getByText('Authorized Org Dashboard')).toBeInTheDocument();
  });
});
