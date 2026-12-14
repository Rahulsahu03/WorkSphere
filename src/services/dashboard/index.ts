import { APP_CONFIG } from '@/config/app';
import type { DashboardServiceAdapter } from './dashboard-adapter';
import { HttpDashboardAdapter } from './http-dashboard-adapter';
import { dashboardService as mockDashboardService } from './mock-dashboard-adapter';

export const dashboardService: DashboardServiceAdapter =
  APP_CONFIG.dataAdapterMode === 'mock'
    ? mockDashboardService
    : new HttpDashboardAdapter();
