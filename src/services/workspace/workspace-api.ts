import { APP_CONFIG } from '@/config/app';
import { apiFetch, getStoredTokens } from '@/services/api/api-client';
import type { TaskItem } from '@/types/domain';

export interface TeamRecord {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  members: Array<{ userId: string; fullName: string; email: string }>;
}

export interface InvitationRecord {
  id: string;
  organizationId: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
}

export interface TaskDetailPayload {
  task: TaskItem;
  subtasks: Array<{ id: string; task_id: string; title: string; completed: boolean }>;
  comments: Array<{ id: string; author_name: string; body: string; created_at: string }>;
  attachments: Array<{
    id: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>;
  activity: Array<{
    id: string;
    actor_name: string;
    action: string;
    created_at: string;
  }>;
}

export const workspaceApi = {
  async listMembers() {
    return apiFetch<{
      members: Array<{
        id: string;
        email: string;
        fullName: string;
        jobTitle: string;
        role: string;
        organizationName: string;
      }>;
    }>('/organizations/members');
  },

  async listTeams() {
    return apiFetch<{ teams: TeamRecord[] }>('/teams');
  },

  async createTeam(input: { name: string; description: string }) {
    return apiFetch<{ team: TeamRecord }>('/teams', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async listInvitations() {
    return apiFetch<{ invitations: InvitationRecord[] }>('/invitations');
  },

  async createInvitation(input: { email: string; role: string }) {
    return apiFetch<{ invitation: InvitationRecord; inviteToken: string }>('/invitations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async revokeInvitation(id: string) {
    return apiFetch<{ success: boolean }>(`/invitations/${id}/revoke`, {
      method: 'POST',
    });
  },

  async getTaskDetail(taskId: string) {
    return apiFetch<TaskDetailPayload>(`/tasks/${taskId}`);
  },

  async addSubtask(taskId: string, title: string) {
    return apiFetch(`/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  async toggleSubtask(subtaskId: string, completed: boolean) {
    return apiFetch(`/subtasks/${subtaskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    });
  },

  async addComment(taskId: string, body: string) {
    return apiFetch(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  async uploadAttachment(taskId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch(`/tasks/${taskId}/attachments`, {
      method: 'POST',
      isFormData: true,
      body: formData,
    });
  },

  async downloadAttachment(attachmentId: string, filename: string) {
    const tokens = getStoredTokens();
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/attachments/${attachmentId}/download`, {
      headers: tokens?.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : {},
    });
    if (!res.ok) throw new Error('Unable to download attachment.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },

  async listWorkflows() {
    return apiFetch<{
      workflows: Array<{
        id: string;
        organizationId: string;
        name: string;
        trigger: string;
        action: string;
        enabled: boolean;
        executionsThisWeek: number;
      }>;
    }>('/workflows');
  },

  async createWorkflow(input: {
    name: string;
    triggerEvent: string;
    actionType: string;
    message: string;
  }) {
    return apiFetch('/workflows', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async toggleWorkflow(id: string) {
    return apiFetch(`/workflows/${id}/toggle`, { method: 'PATCH' });
  },

  async listWorkflowExecutions() {
    return apiFetch<{
      executions: Array<{
        id: string;
        rule_name: string;
        status: string;
        idempotency_key: string;
        executed_at: string;
      }>;
    }>('/workflows/executions');
  },

  async getAnalytics() {
    return apiFetch<{
      source: string;
      analytics: Record<string, unknown>;
    }>('/analytics');
  },

  async listAuditLogs() {
    return apiFetch<{
      auditLogs: Array<{
        id: string;
        action: string;
        actor_role: string;
        resource_type: string;
        resource_id: string;
        outcome: string;
        created_at: string;
      }>;
    }>('/audit');
  },

  async listAiProposals() {
    return apiFetch<{
      proposals: Array<{
        id: string;
        action_type: string;
        status: string;
        idempotency_key: string;
        created_at: string;
      }>;
    }>('/ai/proposals');
  },

  async createAiProposal(input: {
    actionType: 'create_task_proposal' | 'mark_task_done_proposal';
    idempotencyKey: string;
    payload: {
      projectId?: string;
      taskId?: string;
      title?: string;
      description?: string;
      priority?: 'low' | 'medium' | 'high' | 'urgent';
    };
  }) {
    return apiFetch<{ proposal: { id: string; status: string }; deduplicated: boolean }>(
      '/ai/proposals',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  async approveAiProposal(proposalId: string) {
    return apiFetch<{ approved: boolean; result: Record<string, unknown> }>(
      `/ai/proposals/${proposalId}/approve`,
      { method: 'POST' },
    );
  },
};
