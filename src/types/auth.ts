export type UserRole =
  | 'platform_admin'
  | 'organization_owner'
  | 'project_manager'
  | 'team_member';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: 'starter' | 'growth' | 'enterprise';
  memberCount: number;
  activeProjectsCount: number;
  status: 'active' | 'trial' | 'suspended';
  createdAt: string;
}

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  jobTitle: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
  avatarInitials: string;
  emailNotifications: boolean;
  workflowDigest: boolean;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  organizationName: string;
  role: Exclude<UserRole, 'platform_admin'>;
  password: string;
}

export interface ProfileUpdatePayload {
  fullName: string;
  jobTitle: string;
  emailNotifications: boolean;
  workflowDigest: boolean;
}
