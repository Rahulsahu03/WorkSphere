import type { ReactNode } from 'react';
import { RoleGuard } from '@/components/common/role-guard';
import { DashboardShell } from '@/components/navigation/dashboard-shell';

export default function OrganizationOwnerLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={['organization_owner']}>
      <DashboardShell role="organization_owner">{children}</DashboardShell>
    </RoleGuard>
  );
}
