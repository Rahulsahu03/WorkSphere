import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid work email address.'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters.')
    .max(100, 'Password is too long.'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(80, 'Full name cannot exceed 80 characters.'),
    email: z.string().trim().email('Please enter a valid email address.'),
    organizationName: z
      .string()
      .trim()
      .min(2, 'Organization name must be at least 2 characters.')
      .max(80, 'Organization name cannot exceed 80 characters.'),
    role: z.enum(['organization_owner', 'project_manager', 'team_member']),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(100, 'Password is too long.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(80, 'Full name cannot exceed 80 characters.'),
  jobTitle: z
    .string()
    .trim()
    .min(2, 'Job title must be at least 2 characters.')
    .max(80, 'Job title cannot exceed 80 characters.'),
  emailNotifications: z.boolean(),
  workflowDigest: z.boolean(),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

export const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Project name must be at least 3 characters.')
    .max(80, 'Project name cannot exceed 80 characters.'),
  code: z
    .string()
    .trim()
    .min(2, 'Project code must be 2–10 characters.')
    .max(10, 'Project code cannot exceed 10 characters.')
    .regex(/^[A-Za-z0-9-]+$/, 'Project code may only contain letters, numbers, and hyphens.'),
  description: z
    .string()
    .trim()
    .min(10, 'Please provide a description of at least 10 characters.')
    .max(500, 'Description cannot exceed 500 characters.'),
  status: z.enum(['planning', 'active', 'at_risk', 'completed']),
  dueDate: z.string().min(1, 'Please select a target due date.'),
  tagsText: z.string().max(120, 'Tags input is too long.').optional().default(''),
});

export type CreateProjectFormValues = z.infer<typeof createProjectSchema>;

export const createTaskSchema = z.object({
  projectId: z.string().min(1, 'Please select a project.'),
  title: z
    .string()
    .trim()
    .min(3, 'Task title must be at least 3 characters.')
    .max(100, 'Task title cannot exceed 100 characters.'),
  description: z
    .string()
    .trim()
    .min(8, 'Task description must be at least 8 characters.')
    .max(500, 'Description cannot exceed 500 characters.'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  assigneeName: z
    .string()
    .trim()
    .min(2, 'Assignee name must be at least 2 characters.')
    .max(60, 'Assignee name is too long.'),
  dueDate: z.string().min(1, 'Please select a due date.'),
});

export type CreateTaskFormValues = z.infer<typeof createTaskSchema>;
