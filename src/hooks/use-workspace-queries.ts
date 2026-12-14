'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/providers/auth-provider';
import { dashboardService } from '@/services/dashboard';
import { projectService } from '@/services/projects';
import { taskService } from '@/services/tasks';
import type { CreateProjectInput, CreateTaskInput, TaskStatus } from '@/types/domain';

export function useDashboardQuery(simulateError = false) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['dashboard', user?.role, user?.organizationId, user?.fullName, simulateError],
    queryFn: () => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      return dashboardService.getDashboardSnapshot({
        role: user.role,
        organizationId: user.organizationId,
        userName: user.fullName,
        simulateError,
      });
    },
    enabled: Boolean(user),
  });
}

export function useProjectsQuery(simulateError = false) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['projects', user?.organizationId, simulateError],
    queryFn: () => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      return projectService.listProjects({
        organizationId: user.organizationId,
        simulateError,
      });
    },
    enabled: Boolean(user),
  });
}

export function useCreateProjectMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProjectInput) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      return projectService.createProject(
        user.organizationId,
        user.fullName,
        input,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useTasksQuery(options?: { assigneeOnly?: boolean; simulateError?: boolean }) {
  const { user } = useAuth();
  const assigneeOnly =
    options?.assigneeOnly ?? (user?.role === 'team_member');

  return useQuery({
    queryKey: [
      'tasks',
      user?.organizationId,
      assigneeOnly ? user?.fullName : 'all',
      Boolean(options?.simulateError),
    ],
    queryFn: () => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      return taskService.listTasks({
        organizationId: user.organizationId,
        assigneeOnly: assigneeOnly ? user.fullName : undefined,
        simulateError: options?.simulateError,
      });
    },
    enabled: Boolean(user),
  });
}

export function useCreateTaskMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      projectName,
      input,
    }: {
      projectName: string;
      input: CreateTaskInput;
    }) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      return taskService.createTask(user.organizationId, projectName, input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUpdateTaskStatusMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      taskId,
      status,
      version,
    }: {
      taskId: string;
      status: TaskStatus;
      version?: number;
    }) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      return taskService.updateTaskStatus(user.organizationId, taskId, status, version);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
