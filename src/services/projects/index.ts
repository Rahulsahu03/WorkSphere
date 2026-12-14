 import { APP_CONFIG } from '@/config/app';
import { HttpProjectAdapter } from './http-project-adapter';
import { projectService as mockProjectService } from './mock-project-adapter';
import type { ProjectServiceAdapter } from './project-adapter';

export const projectService: ProjectServiceAdapter =
  APP_CONFIG.dataAdapterMode === 'mock'
    ? mockProjectService
    : new HttpProjectAdapter();
