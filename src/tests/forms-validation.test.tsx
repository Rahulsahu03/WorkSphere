import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LoginForm } from '@/features/auth/login-form';
import { ProfileWorkspace } from '@/features/auth/profile-workspace';
import { RegisterForm } from '@/features/auth/register-form';
import { CreateProjectForm } from '@/features/projects/create-project-form';
import { CreateTaskForm } from '@/features/tasks/create-task-form';
import { SEED_PROJECTS } from '@/services/mock/seed-data';
import { getSeedUserByRole, renderWithProviders } from './test-utils';

describe('Form validation and error handling (React Hook Form + Zod)', () => {
  it('validates invalid email and short password on LoginForm', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm />, { user: null });

    await user.type(screen.getByLabelText(/Work Email/i), 'not-an-email');
    await user.type(screen.getByLabelText(/Password/i), '123');
    await user.click(screen.getByRole('button', { name: /^Sign in$/i }));

    expect(
      await screen.findByText('Please enter a valid work email address.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Password must be at least 6 characters.'),
    ).toBeInTheDocument();
  });

  it('shows safe error when unknown demo email is submitted on LoginForm', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm />, { user: null });

    await user.type(screen.getByLabelText(/Work Email/i), 'unknown@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /^Sign in$/i }));

    expect(
      await screen.findByText(/No demo account found for that email/i),
    ).toBeInTheDocument();
  });

  it('validates mismatched passwords on RegisterForm', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterForm />, { user: null });

    await user.type(screen.getByLabelText(/Full Name/i), 'Jordan Lee');
    await user.type(screen.getByLabelText(/Work Email/i), 'jordan@vertex.io');
    await user.type(screen.getByLabelText(/Organization Name/i), 'Vertex Corp');
    await user.type(screen.getByLabelText(/^Password/i), 'password123');
    await user.type(screen.getByLabelText(/Confirm Password/i), 'different123');
    await user.click(screen.getByRole('button', { name: /Create workspace account/i }));

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
  });

  it('validates CreateProjectForm and supports AI Draft assistance', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    renderWithProviders(<CreateProjectForm onSuccess={onSuccess} />, {
      user: getSeedUserByRole('project_manager'),
    });

    await user.click(screen.getByRole('button', { name: /Create Project/i }));
    expect(
      await screen.findByText('Project name must be at least 3 characters.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Project Name/i), 'Audit Trail Upgrade');
    await user.type(screen.getByLabelText(/Project Code/i), 'AUD-01');
    await user.click(screen.getByRole('button', { name: /Draft with AI/i }));

    await waitFor(() => {
      expect(screen.getByText('AI Suggestion')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Create Project/i }));
    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('validates ProfileWorkspace inputs', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProfileWorkspace />, {
      user: getSeedUserByRole('team_member'),
    });

    const titleInput = screen.getByLabelText(/Job Title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'A');
    await user.click(screen.getByRole('button', { name: /Save Profile Changes/i }));

    expect(
      await screen.findByText('Job title must be at least 2 characters.'),
    ).toBeInTheDocument();
  });

  it('validates CreateTaskForm invalid inputs and creates task on valid submission', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    const acmeProjects = SEED_PROJECTS.filter((p) => p.organizationId === 'org-acme');

    renderWithProviders(
      <CreateTaskForm projects={acmeProjects} onSuccess={onSuccess} />,
      { user: getSeedUserByRole('project_manager') },
    );

    await user.click(screen.getByRole('button', { name: /Create Task/i }));
    expect(
      await screen.findByText('Task title must be at least 3 characters.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Task description must be at least 8 characters.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Task Title/i), 'Verify tenant RBAC checks');
    await user.type(
      screen.getByLabelText(/Description/i),
      'Ensure every mock endpoint filters by organizationId.',
    );
    await user.click(screen.getByRole('button', { name: /Create Task/i }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });
});
