import type { ReactNode } from 'react';
import { RoleGuard } from '@/components/common/role-guard';
import { DashboardShell } from '@/components/navigation/dashboard-shell';

export default function PlatformAdminLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={['platform_admin']}>
      <DashboardShell role="platform_admin">{children}</DashboardShell>
    </RoleGuard>
  );
}
