import type { CreateTaskInput, TaskItem, TaskStatus } from '@/types/domain';

export interface TaskListOptions {
  organizationId: string;
  assigneeOnly?: string;
  simulateError?: boolean;
}

export interface TaskServiceAdapter {
  listTasks(options: TaskListOptions): Promise<TaskItem[]>;
  createTask(
    organizationId: string,
    projectName: string,
    input: CreateTaskInput,
  ): Promise<TaskItem>;
  updateTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus,
    version?: number,
  ): Promise<TaskItem>;
}
