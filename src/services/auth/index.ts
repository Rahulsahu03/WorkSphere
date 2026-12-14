import { APP_CONFIG } from '@/config/app';
import type { AuthServiceAdapter } from './auth-adapter';
import { HttpAuthAdapter } from './http-auth-adapter';
import { MockAuthAdapter } from './mock-auth-adapter';

export const authService: AuthServiceAdapter =
  APP_CONFIG.dataAdapterMode === 'mock'
    ? new MockAuthAdapter()
    : new HttpAuthAdapter();
