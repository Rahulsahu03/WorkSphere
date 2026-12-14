import { z } from 'zod';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  organizationName: z.string().trim().min(2).max(80),
  role: z.enum(['organization_owner', 'project_manager', 'team_member']).default('organization_owner'),
  password: z.string().min(8).max(120),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(120),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  jobTitle: z.string().trim().min(2).max(80),
  emailNotifications: z.boolean(),
  workflowDigest: z.boolean(),
});
