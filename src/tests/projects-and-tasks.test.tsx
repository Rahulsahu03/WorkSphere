import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ProjectsWorkspace } from '@/features/projects/projects-workspace';
import { TasksWorkspace } from '@/features/tasks/tasks-workspace';
import { getSeedUserByRole, renderWithProviders } from './test-utils';

describe('Projects and Tasks workspaces (loading, empty, error, success)', () => {
  it('renders loading state, projects list, empty search state, and simulated error recovery', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProjectsWorkspace />, {
      user: getSeedUserByRole('organization_owner'),
    });

    expect(screen.getByText('Loading projects...')).toBeInTheDocument();

    expect(
      await screen.findByText('Q4 Multi-Region Cloud Migration'),
    ).toBeInTheDocument();

    // Ensure Nova FinTech tenant project is isolated and NOT visible to Acme user
    expect(
      screen.queryByText('Nova Instant Settlement Ledger'),
    ).not.toBeInTheDocument();

    // Empty state via search
    const searchInput = screen.getByLabelText(/Search projects/i);
    await user.type(searchInput, 'non-existent-project-xyz');
    expect(screen.getByText('No matching projects found')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Clear Filters/i }));
    expect(screen.getByText('Q4 Multi-Region Cloud Migration')).toBeInTheDocument();

    // Simulated error state & retry recovery
    await user.click(screen.getByLabelText(/Simulate error state/i));
    expect(await screen.findByText('Failed to load projects')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Retry/i }));
    await waitFor(() => {
      expect(
        screen.getByText('Q4 Multi-Region Cloud Migration'),
      ).toBeInTheDocument();
    });
  });

  it('allows updating task status in TasksWorkspace', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksWorkspace />, {
      user: getSeedUserByRole('project_manager'),
    });

    const statusSelect = await screen.findByLabelText(
      /Update status for Define escalation thresholds/i,
    );
    expect(statusSelect).toHaveValue('todo');

    await user.selectOptions(statusSelect, 'in_progress');
    await waitFor(() => {
      expect(statusSelect).toHaveValue('in_progress');
    });
  });
});
