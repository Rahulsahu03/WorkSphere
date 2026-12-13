import { SEED_TASKS } from '@/services/mock/seed-data';
import type { CreateTaskInput, TaskItem, TaskStatus } from '@/types/domain';
import type { TaskListOptions, TaskServiceAdapter } from './task-adapter';

class MockTaskAdapter implements TaskServiceAdapter {
  private tasks: TaskItem[] = [...SEED_TASKS];

  async listTasks(options: TaskListOptions): Promise<TaskItem[]> {
    await new Promise((resolve) => setTimeout(resolve, 150));

    if (options.simulateError) {
      throw new Error('Failed to fetch tasks from the workspace service.');
    }

    let scoped =
      options.organizationId === 'platform-global'
        ? [...this.tasks]
        : this.tasks.filter((task) => task.organizationId === options.organizationId);

    if (options.assigneeOnly) {
      const target = options.assigneeOnly.toLowerCase();
      scoped = scoped.filter((task) => task.assigneeName.toLowerCase() === target);
    }

    return scoped;
  }

  async createTask(
    organizationId: string,
    projectName: string,
    input: CreateTaskInput,
  ): Promise<TaskItem> {
    await new Promise((resolve) => setTimeout(resolve, 170));

    const created: TaskItem = {
      id: `TSK-${Math.floor(500 + Math.random() * 490)}`,
      organizationId,
      projectId: input.projectId,
      projectName,
      title: input.title.trim(),
      description: input.description.trim(),
      status: 'todo',
      priority: input.priority,
      assigneeName: input.assigneeName.trim(),
      assigneeRole: 'Team Member',
      dueDate: input.dueDate,
      isOverdue: false,
      updatedAt: new Date().toISOString(),
    };

    this.tasks = [created, ...this.tasks];
    return created;
  }

  async updateTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus,
  ): Promise<TaskItem> {
    await new Promise((resolve) => setTimeout(resolve, 120));

    const existing = this.tasks.find(
      (task) =>
        task.id === taskId &&
        (organizationId === 'platform-global' || task.organizationId === organizationId),
    );

    if (!existing) {
      throw new Error('Task not found or inaccessible in your organization.');
    }

    const updated: TaskItem = {
      ...existing,
      status,
      isOverdue: status === 'done' ? false : existing.isOverdue,
      updatedAt: new Date().toISOString(),
    };

    this.tasks = this.tasks.map((task) => (task.id === taskId ? updated : task));
    return updated;
  }
}

export const taskService: TaskServiceAdapter = new MockTaskAdapter();
