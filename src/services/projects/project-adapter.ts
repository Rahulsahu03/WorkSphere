import type { CreateProjectInput, Project } from '@/types/domain';

export interface ProjectListOptions {
  organizationId: string;
  simulateError?: boolean;
}

export interface ProjectServiceAdapter {
  listProjects(options: ProjectListOptions): Promise<Project[]>;
  createProject(organizationId: string, ownerName: string, input: CreateProjectInput): Promise<Project>;
}
