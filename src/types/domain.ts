export type ProjectStatus = 'planning' | 'active' | 'at_risk' | 'completed';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface Project {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string;
  status: ProjectStatus;
  progress: number;
  ownerName: string;
  dueDate: string;
  milestoneCount: number;
  completedMilestones: number;
  tags: string[];
  version?: number;
  updatedAt: string;
}

export interface CreateProjectInput {
  name: string;
  code: string;
  description: string;
  status: ProjectStatus;
  dueDate: string;
  tags: string[];
}

export interface TaskItem {
  id: string;
  organizationId: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeName: string;
  assigneeRole: string;
  dueDate: string;
  isOverdue: boolean;
  version?: number;
  updatedAt: string;
}

export interface CreateTaskInput {
  projectId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  assigneeName: string;
  dueDate: string;
}

export interface WorkflowRuleSummary {
  id: string;
  organizationId: string;
  name: string;
  trigger: string;
  action: string;
  enabled: boolean;
  executionsThisWeek: number;
}

export interface NotificationItem {
  id: string;
  organizationId: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  severity: 'info' | 'warning' | 'success';
}

export interface DashboardMetric {
  id: string;
  label: string;
  value: string;
  delta: string;
  trend: 'up' | 'down' | 'neutral';
}
