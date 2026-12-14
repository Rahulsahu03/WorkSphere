import {
  apiFetch,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from '@/services/api/api-client';
import { SEED_DEMO_USERS } from '@/services/mock/seed-data';
import type {
  LoginCredentials,
  ProfileUpdatePayload,
  RegisterPayload,
  UserRole,
  UserSession,
} from '@/types/auth';
import type { AuthServiceAdapter } from './auth-adapter';

const DEMO_ROLE_EMAIL: Record<UserRole, string> = {
  platform_admin: 'admin@worksphere.demo',
  organization_owner: 'owner@acme.demo',
  project_manager: 'pm@acme.demo',
  team_member: 'member@acme.demo',
};

const DEMO_SEEDED_PASSWORD = 'WorkSphere#2026';

interface AuthApiResponse {
  accessToken: string;
  refreshToken: string;
  user: UserSession;
}

export class HttpAuthAdapter implements AuthServiceAdapter {
  getDemoAccounts(): UserSession[] {
    return SEED_DEMO_USERS.slice(0, 4);
  }

  async getCurrentSession(): Promise<UserSession | null> {
    const tokens = getStoredTokens();
    if (!tokens?.accessToken) return null;
    try {
      const res = await apiFetch<{ user: UserSession }>('/auth/me');
      return res.user;
    } catch {
      clearStoredTokens();
      return null;
    }
  }

  async login(credentials: LoginCredentials): Promise<UserSession> {
    const res = await apiFetch<AuthApiResponse>('/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify(credentials),
    });
    setStoredTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    return res.user;
  }

  async register(payload: RegisterPayload): Promise<UserSession> {
    const res = await apiFetch<AuthApiResponse>('/auth/register', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify(payload),
    });
    setStoredTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    return res.user;
  }

  async switchDemoRole(role: UserRole): Promise<UserSession> {
    return this.login({
      email: DEMO_ROLE_EMAIL[role],
      password: DEMO_SEEDED_PASSWORD,
    });
  }

  async updateProfile(_userId: string, payload: ProfileUpdatePayload): Promise<UserSession> {
    const res = await apiFetch<{ user: UserSession }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.user;
  }

  async logout(): Promise<void> {
    const tokens = getStoredTokens();
    try {
      if (tokens?.accessToken) {
        await apiFetch('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: tokens.refreshToken }),
        });
      }
    } finally {
      clearStoredTokens();
    }
  }
}
