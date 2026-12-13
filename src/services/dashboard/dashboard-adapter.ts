import type { Organization, UserRole } from '@/types/auth';
import type {
  DashboardMetric,
  NotificationItem,
  WorkflowRuleSummary,
} from '@/types/domain';

export interface DashboardSnapshot {
  metrics: DashboardMetric[];
  organizations: Organization[];
  workflows: WorkflowRuleSummary[];
  notifications: NotificationItem[];
}

export interface DashboardServiceAdapter {
  getDashboardSnapshot(params: {
    role: UserRole;
    organizationId: string;
    userName: string;
    simulateError?: boolean;
  }): Promise<DashboardSnapshot>;
}
