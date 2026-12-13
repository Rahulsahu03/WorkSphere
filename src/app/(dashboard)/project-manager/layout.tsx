import type { ReactNode } from 'react';
import { RoleGuard } from '@/components/common/role-guard';
import { DashboardShell } from '@/components/navigation/dashboard-shell';

export default function ProjectManagerLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={['project_manager']}>
      <DashboardShell role="project_manager">{children}</DashboardShell>
    </RoleGuard>
  );
}
