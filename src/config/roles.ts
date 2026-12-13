import type { UserRole } from '@/types/auth';

export interface RoleMeta {
  role: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  defaultRoute: string;
  badgeColor: string;
  canManageTenants: boolean;
  canCreateProjects: boolean;
  canCreateTasks: boolean;
  canManageWorkflows: boolean;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  platform_admin: {
    role: 'platform_admin',
    label: 'Platform Administrator',
    shortLabel: 'Platform Admin',
    description: 'Oversees multi-tenant organizations, platform health, and global governance.',
    defaultRoute: '/platform-admin',
    badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
    canManageTenants: true,
    canCreateProjects: false,
    canCreateTasks: false,
    canManageWorkflows: false,
  },
  organization_owner: {
    role: 'organization_owner',
    label: 'Organization Owner',
    shortLabel: 'Org Owner',
    description: 'Manages organization workspace, teams, projects, and workflow governance.',
    defaultRoute: '/organization',
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    canManageTenants: false,
    canCreateProjects: true,
    canCreateTasks: true,
    canManageWorkflows: true,
  },
  project_manager: {
    role: 'project_manager',
    label: 'Project Manager',
    shortLabel: 'Project Manager',
    description: 'Plans projects, assigns tasks, tracks milestones, and configures automations.',
    defaultRoute: '/project-manager',
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
    canManageTenants: false,
    canCreateProjects: true,
    canCreateTasks: true,
    canManageWorkflows: true,
  },
  team_member: {
    role: 'team_member',
    label: 'Team Member',
    shortLabel: 'Team Member',
    description: 'Executes assigned tasks, collaborates on deliverables, and updates progress.',
    defaultRoute: '/member',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    canManageTenants: false,
    canCreateProjects: false,
    canCreateTasks: true,
    canManageWorkflows: false,
  },
};

export function getDefaultRouteForRole(role: UserRole): string {
  return ROLE_META[role].defaultRoute;
}

export function getRoleLabel(role: UserRole): string {
  return ROLE_META[role].label;
}
