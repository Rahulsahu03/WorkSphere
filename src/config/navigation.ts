import type { UserRole } from '@/types/auth';

export type NavIconName =
  | 'layout'
  | 'building'
  | 'folder'
  | 'check-square'
  | 'users'
  | 'workflow'
  | 'shield'
  | 'user';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconName;
  description?: string;
}

export interface RoleNavigationConfig {
  role: UserRole;
  workspaceTitle: string;
  accentLabel: string;
  items: NavItem[];
}

export const ROLE_NAVIGATION: Record<UserRole, RoleNavigationConfig> = {
  platform_admin: {
    role: 'platform_admin',
    workspaceTitle: 'Platform Control Center',
    accentLabel: 'Global Governance',
    items: [
      {
        id: 'pa-overview',
        label: 'Platform Overview',
        href: '/platform-admin',
        icon: 'layout',
      },
      {
        id: 'pa-tenants',
        label: 'Tenant Organizations',
        href: '/platform-admin/tenants',
        icon: 'building',
      },
      {
        id: 'pa-governance',
        label: 'Security & Audit',
        href: '/platform-admin/governance',
        icon: 'shield',
      },
      {
        id: 'pa-profile',
        label: 'My Profile',
        href: '/platform-admin/profile',
        icon: 'user',
      },
    ],
  },
  organization_owner: {
    role: 'organization_owner',
    workspaceTitle: 'Organization Workspace',
    accentLabel: 'Tenant Owner',
    items: [
      {
        id: 'org-overview',
        label: 'Executive Overview',
        href: '/organization',
        icon: 'layout',
      },
      {
        id: 'org-projects',
        label: 'Projects',
        href: '/organization/projects',
        icon: 'folder',
      },
      {
        id: 'org-tasks',
        label: 'All Tasks',
        href: '/organization/tasks',
        icon: 'check-square',
      },
      {
        id: 'org-team',
        label: 'Teams & Access',
        href: '/organization/team',
        icon: 'users',
      },
      {
        id: 'org-profile',
        label: 'My Profile',
        href: '/organization/profile',
        icon: 'user',
      },
    ],
  },
  project_manager: {
    role: 'project_manager',
    workspaceTitle: 'Delivery & Planning',
    accentLabel: 'Project Manager',
    items: [
      {
        id: 'pm-overview',
        label: 'Delivery Dashboard',
        href: '/project-manager',
        icon: 'layout',
      },
      {
        id: 'pm-projects',
        label: 'Managed Projects',
        href: '/project-manager/projects',
        icon: 'folder',
      },
      {
        id: 'pm-tasks',
        label: 'Task Board',
        href: '/project-manager/tasks',
        icon: 'check-square',
      },
      {
        id: 'pm-workflows',
        label: 'Workflow Rules',
        href: '/project-manager/workflows',
        icon: 'workflow',
      },
      {
        id: 'pm-profile',
        label: 'My Profile',
        href: '/project-manager/profile',
        icon: 'user',
      },
    ],
  },
  team_member: {
    role: 'team_member',
    workspaceTitle: 'My Work & Tasks',
    accentLabel: 'Contributor',
    items: [
      {
        id: 'tm-overview',
        label: 'My Workspace',
        href: '/member',
        icon: 'layout',
      },
      {
        id: 'tm-tasks',
        label: 'My Tasks',
        href: '/member/tasks',
        icon: 'check-square',
      },
      {
        id: 'tm-projects',
        label: 'Assigned Projects',
        href: '/member/projects',
        icon: 'folder',
      },
      {
        id: 'tm-profile',
        label: 'My Profile',
        href: '/member/profile',
        icon: 'user',
      },
    ],
  },
};
