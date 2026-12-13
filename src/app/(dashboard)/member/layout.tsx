import type { ReactNode } from 'react';
import { RoleGuard } from '@/components/common/role-guard';
import { DashboardShell } from '@/components/navigation/dashboard-shell';

export default function TeamMemberLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={['team_member']}>
      <DashboardShell role="team_member">{children}</DashboardShell>
    </RoleGuard>
  );
}
