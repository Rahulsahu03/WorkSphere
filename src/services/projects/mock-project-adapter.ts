import { SEED_PROJECTS } from '@/services/mock/seed-data';
import type { CreateProjectInput, Project } from '@/types/domain';
import type { ProjectListOptions, ProjectServiceAdapter } from './project-adapter';

class MockProjectAdapter implements ProjectServiceAdapter {
  private projects: Project[] = [...SEED_PROJECTS];

  async listProjects(options: ProjectListOptions): Promise<Project[]> {
    await new Promise((resolve) => setTimeout(resolve, 160));

    if (options.simulateError) {
      throw new Error('Unable to load projects right now. Please retry.');
    }

    // Platform admins see high-level summary across orgs or scoped org projects
    if (options.organizationId === 'platform-global') {
      return [...this.projects];
    }

    return this.projects.filter(
      (project) => project.organizationId === options.organizationId,
    );
  }

  async createProject(
    organizationId: string,
    ownerName: string,
    input: CreateProjectInput,
  ): Promise<Project> {
    await new Promise((resolve) => setTimeout(resolve, 180));

    const created: Project = {
      id: `PRJ-${Math.floor(110 + Math.random() * 880)}`,
      organizationId,
      code: input.code.toUpperCase(),
      name: input.name.trim(),
      description: input.description.trim(),
      status: input.status,
      progress: input.status === 'completed' ? 100 : input.status === 'active' ? 15 : 0,
      ownerName,
      dueDate: input.dueDate,
      milestoneCount: 4,
      completedMilestones: input.status === 'completed' ? 4 : 0,
      tags: input.tags,
      updatedAt: new Date().toISOString(),
    };

    this.projects = [created, ...this.projects];
    return created;
  }
}

export const projectService: ProjectServiceAdapter = new MockProjectAdapter();
