import { APP_CONFIG } from '@/config/app';
import { HttpTaskAdapter } from './http-task-adapter';
import { taskService as mockTaskService } from './mock-task-adapter';
import type { TaskServiceAdapter } from './task-adapter';

export const taskService: TaskServiceAdapter =
  APP_CONFIG.dataAdapterMode === 'mock'
    ? mockTaskService
    : new HttpTaskAdapter();
