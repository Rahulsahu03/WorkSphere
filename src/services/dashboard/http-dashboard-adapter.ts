import { apiFetch } from '@/services/api/api-client';
import type { UserRole } from '@/types/auth';
import type { DashboardServiceAdapter, DashboardSnapshot } from './dashboard-adapter';

export class HttpDashboardAdapter implements DashboardServiceAdapter {
  async getDashboardSnapshot(params: {
    role: UserRole;
    organizationId: string;
    userName: string;
    simulateError?: boolean;
  }): Promise<DashboardSnapshot> {
    if (params.simulateError) {
      throw new Error('Simulated dashboard error.');
    }
    return apiFetch<DashboardSnapshot>('/dashboard');
  }
}
