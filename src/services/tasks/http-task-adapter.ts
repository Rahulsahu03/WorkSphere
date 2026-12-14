import { apiFetch } from '@/services/api/api-client';
import type { CreateTaskInput, TaskItem, TaskStatus } from '@/types/domain';
import type { TaskListOptions, TaskServiceAdapter } from './task-adapter';

export class HttpTaskAdapter implements TaskServiceAdapter {
  async listTasks(options: TaskListOptions): Promise<TaskItem[]> {
    if (options.simulateError) {
      throw new Error('Simulated error state enabled for verification.');
    }
    const qs = options.assigneeOnly ? '?assigneeOnly=true' : '';
    const res = await apiFetch<{ tasks: TaskItem[] }>(`/tasks${qs}`);
    return res.tasks;
  }

  async createTask(
    _organizationId: string,
    _projectName: string,
    input: CreateTaskInput,
  ): Promise<TaskItem> {
    const res = await apiFetch<{ task: TaskItem }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.task;
  }

  async updateTaskStatus(
    _organizationId: string,
    taskId: string,
    status: TaskStatus,
    version?: number,
  ): Promise<TaskItem> {
    const res = await apiFetch<{ task: TaskItem }>(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(version !== undefined ? { version } : {}) }),
    });
    return res.task;
  }
}
