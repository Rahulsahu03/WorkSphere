import type {
  LoginCredentials,
  ProfileUpdatePayload,
  RegisterPayload,
  UserRole,
  UserSession,
} from '@/types/auth';

export interface AuthServiceAdapter {
  getCurrentSession(): Promise<UserSession | null>;
  login(credentials: LoginCredentials): Promise<UserSession>;
  register(payload: RegisterPayload): Promise<UserSession>;
  switchDemoRole(role: UserRole): Promise<UserSession>;
  updateProfile(userId: string, payload: ProfileUpdatePayload): Promise<UserSession>;
  logout(): Promise<void>;
  getDemoAccounts(): UserSession[];
}
