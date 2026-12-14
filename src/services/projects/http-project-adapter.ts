import { apiFetch } from '@/services/api/api-client';
import type { CreateProjectInput, Project } from '@/types/domain';
import type { ProjectListOptions, ProjectServiceAdapter } from './project-adapter';

export class HttpProjectAdapter implements ProjectServiceAdapter {
  async listProjects(options: ProjectListOptions): Promise<Project[]> {
    if (options.simulateError) {
      throw new Error('Simulated error state enabled for verification.');
    }
    const res = await apiFetch<{ projects: Project[] }>('/projects');
    return res.projects;
  }

  async createProject(
    _organizationId: string,
    _ownerName: string,
    input: CreateProjectInput,
  ): Promise<Project> {
    const res = await apiFetch<{ project: Project }>('/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.project;
  }
}
