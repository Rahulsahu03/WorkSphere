import { getInitials } from '@/lib/utils';
import { SEED_DEMO_USERS } from '@/services/mock/seed-data';
import type {
  LoginCredentials,
  ProfileUpdatePayload,
  RegisterPayload,
  UserRole,
  UserSession,
} from '@/types/auth';
import type { AuthServiceAdapter } from './auth-adapter';

const SESSION_STORAGE_KEY = 'worksphere.mock.session.v1';

/**
 * Mock authentication adapter for Assessment 01 frontend development.
 * IMPORTANT: This is NOT production authentication. It uses local browser state
 * and deterministic demo accounts; production security and token validation
 * belong in Assessment 02+ backend services.
 */
export class MockAuthAdapter implements AuthServiceAdapter {
  private demoUsers: UserSession[] = [...SEED_DEMO_USERS];

  getDemoAccounts(): UserSession[] {
    return this.demoUsers.slice(0, 4);
  }

  async getCurrentSession(): Promise<UserSession | null> {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as UserSession;
      if (!parsed?.id || !parsed?.role || !parsed?.organizationId) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async login(credentials: LoginCredentials): Promise<UserSession> {
    await sleep(180);
    const normalizedEmail = credentials.email.trim().toLowerCase();

    if (credentials.password.trim().length < 6) {
      throw new Error('Invalid email or password.');
    }

    const matched = this.demoUsers.find(
      (user) => user.email.toLowerCase() === normalizedEmail,
    );

    if (!matched) {
      throw new Error(
        'No demo account found for that email. Try a demo role button or register a new workspace account.',
      );
    }

    this.persistSession(matched);
    return matched;
  }

  async register(payload: RegisterPayload): Promise<UserSession> {
    await sleep(220);
    const normalizedEmail = payload.email.trim().toLowerCase();
    const existing = this.demoUsers.find(
      (user) => user.email.toLowerCase() === normalizedEmail,
    );
    if (existing) {
      throw new Error('An account with this email already exists in the demo directory.');
    }

    const orgSlug = payload.organizationName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const uniqueOrgSuffix = Date.now().toString(36);

    const newUser: UserSession = {
      id: `usr-${Date.now()}`,
      email: normalizedEmail,
      fullName: payload.fullName.trim(),
      jobTitle:
        payload.role === 'organization_owner'
          ? 'Organization Owner'
          : payload.role === 'project_manager'
            ? 'Project Manager'
            : 'Team Member',
      role: payload.role,
      organizationId: `org-${orgSlug || 'demo'}-${uniqueOrgSuffix}`,
      organizationName: payload.organizationName.trim(),
      avatarInitials: getInitials(payload.fullName),
      emailNotifications: true,
      workflowDigest: true,
    };

    this.demoUsers.push(newUser);
    this.persistSession(newUser);
    return newUser;
  }

  async switchDemoRole(role: UserRole): Promise<UserSession> {
    await sleep(120);
    const target = this.demoUsers.find((user) => user.role === role);
    if (!target) {
      throw new Error(`No demo user configured for role ${role}.`);
    }
    this.persistSession(target);
    return target;
  }

  async updateProfile(userId: string, payload: ProfileUpdatePayload): Promise<UserSession> {
    await sleep(180);
    const current = await this.getCurrentSession();
    if (!current || current.id !== userId) {
      throw new Error('Your session expired. Please sign in again.');
    }

    const updated: UserSession = {
      ...current,
      fullName: payload.fullName.trim(),
      jobTitle: payload.jobTitle.trim(),
      avatarInitials: getInitials(payload.fullName),
      emailNotifications: payload.emailNotifications,
      workflowDigest: payload.workflowDigest,
    };

    this.demoUsers = this.demoUsers.map((user) =>
      user.id === userId ? updated : user,
    );
    this.persistSession(updated);
    return updated;
  }

  async logout(): Promise<void> {
    await sleep(80);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }

  private persistSession(session: UserSession): void {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const authService: AuthServiceAdapter = new MockAuthAdapter();
