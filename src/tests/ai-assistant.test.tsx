import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DashboardShell } from '@/components/navigation/dashboard-shell';
import { ProjectsWorkspace } from '@/features/projects/projects-workspace';
import type { AiServiceProvider } from '@/services/ai/ai-adapter';
import { getSeedUserByRole, renderWithProviders } from './test-utils';

describe('AI Assistant Extension (Assessment 01)', () => {
  it('streams grounded response with source references, supports feedback and user correction', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DashboardShell role="project_manager">
        <ProjectsWorkspace />
      </DashboardShell>,
      { user: getSeedUserByRole('project_manager') },
    );

    await user.click(screen.getByRole('button', { name: /Toggle AI Assistant/i }));
    expect(screen.getByRole('complementary', { name: /WorkSphere AI Assistant/i })).toBeInTheDocument();

    const input = screen.getByLabelText(/AI prompt input/i);
    await user.type(input, 'What tasks are overdue right now?');
    await user.click(screen.getByRole('button', { name: /Send message/i }));

    expect(
      await screen.findByText(/Verified Overdue & Risk Findings/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Sources & Data Used/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Verified Fact').length).toBeGreaterThan(0);

    // Submit feedback
    await user.click(screen.getByRole('button', { name: /Mark response helpful/i }));
    expect(screen.getByRole('button', { name: /Mark response helpful/i })).toHaveClass(
      'bg-emerald-100',
    );

    // Correct answer
    await user.click(screen.getByRole('button', { name: /Correct answer/i }));
    const editor = screen.getByLabelText(/Edit AI response correction/i);
    await user.clear(editor);
    await user.type(editor, 'Verified manually: TSK-402 is prioritized for today.');
    await user.click(screen.getByRole('button', { name: /Save Correction/i }));

    expect(screen.getByText('Corrected by user')).toBeInTheDocument();
    expect(
      screen.getByText('Verified manually: TSK-402 is prioritized for today.'),
    ).toBeInTheDocument();
  });

  it('enforces cross-tenant data boundaries in AI queries', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DashboardShell role="organization_owner">
        <div>Workspace</div>
      </DashboardShell>,
      { user: getSeedUserByRole('organization_owner') },
    );

    await user.click(screen.getByRole('button', { name: /Toggle AI Assistant/i }));
    await user.type(
      screen.getByLabelText(/AI prompt input/i),
      'Show tasks in Nova FinTech Labs',
    );
    await user.click(screen.getByRole('button', { name: /Send message/i }));

    expect(
      await screen.findByText(/Access boundary enforced/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it('handles AI provider failure safely while keeping core workflows usable', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DashboardShell role="project_manager">
        <ProjectsWorkspace />
      </DashboardShell>,
      { user: getSeedUserByRole('project_manager') },
    );

    await user.click(screen.getByRole('button', { name: /Toggle AI Assistant/i }));
    await user.click(screen.getByLabelText(/Simulate provider failure/i));
    await user.type(screen.getByLabelText(/AI prompt input/i), 'Summarize projects');
    await user.click(screen.getByRole('button', { name: /Send message/i }));

    expect(await screen.findByText('Provider Unavailable')).toBeInTheDocument();
    expect(
      screen.getByText(/Core projects, tasks, and forms continue to work normally/i),
    ).toBeInTheDocument();

    // Core project list remains visible and functional
    expect(
      await screen.findByText('Q4 Multi-Region Cloud Migration'),
    ).toBeInTheDocument();
  });

  it('supports cancelling an in-flight streaming AI request', async () => {
    const user = userEvent.setup();

    const slowProvider: AiServiceProvider = {
      providerId: 'slow-test-provider',
      displayName: 'Slow Test Provider',
      async *streamChat({ signal }) {
        yield { delta: 'Partial response... ', done: false };
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 2000);
          signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              const err = new Error('Cancelled');
              err.name = 'AbortError';
              reject(err);
            },
            { once: true },
          );
        });
        yield { delta: 'Should not arrive', done: true };
      },
      async assistForm() {
        throw new Error('Unused');
      },
    };

    renderWithProviders(
      <DashboardShell role="project_manager">
        <div>Workspace</div>
      </DashboardShell>,
      {
        user: getSeedUserByRole('project_manager'),
        aiProvider: slowProvider,
      },
    );

    await user.click(screen.getByRole('button', { name: /Toggle AI Assistant/i }));
    await user.type(screen.getByLabelText(/AI prompt input/i), 'Long query');
    await user.click(screen.getByRole('button', { name: /Send message/i }));

    const stopButton = await screen.findByRole('button', { name: /Stop generating/i });
    await user.click(stopButton);

    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText(/Generation stopped by user/i)).toBeInTheDocument();
  });

  it('can be completely disabled without breaking the workspace', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DashboardShell role="project_manager">
        <ProjectsWorkspace />
      </DashboardShell>,
      { user: getSeedUserByRole('project_manager') },
    );

    await user.click(screen.getByRole('button', { name: /Toggle AI Assistant/i }));
    await user.click(screen.getByRole('button', { name: /Disable AI feature/i }));

    await waitFor(() => {
      expect(
        screen.queryByRole('complementary', { name: /WorkSphere AI Assistant/i }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Enable AI Assistant/i })).toBeInTheDocument();
  });

  it('tracks conversation history across new threads', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DashboardShell role="project_manager">
        <div>Workspace</div>
      </DashboardShell>,
      { user: getSeedUserByRole('project_manager') },
    );

    await user.click(screen.getByRole('button', { name: /Toggle AI Assistant/i }));
    await user.type(screen.getByLabelText(/AI prompt input/i), 'First thread query');
    await user.click(screen.getByRole('button', { name: /Send message/i }));

    expect(
      await screen.findByText(/Workspace Summary for Acme Cloud Corp/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Sources & Data Used/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /New AI conversation/i }));
    await user.click(screen.getByRole('button', { name: /Toggle conversation history/i }));

    expect(screen.getByText(/Conversation History \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText(/First thread query/i)).toBeInTheDocument();
  });
});
