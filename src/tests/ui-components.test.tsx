import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  UnauthorizedState,
} from '@/components/common/state-views';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/ui/table';

describe('Reusable UI & state components', () => {
  it('renders Button loading state and disables clicks', () => {
    render(<Button isLoading>Saving</Button>);
    const btn = screen.getByRole('button', { name: /Saving/i });
    expect(btn).toBeDisabled();
  });

  it('renders FormField with accessible alert error message', () => {
    render(
      <FormField id="email" label="Email" error="Email is invalid" required>
        <Input id="email" hasError />
      </FormField>,
    );

    expect(screen.getByLabelText(/Email/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Email is invalid');
  });

  it('renders LoadingState, EmptyState, ErrorState with retry, and UnauthorizedState', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <div>
        <LoadingState title="Loading test..." />
        <EmptyState title="Nothing here" description="No records found." />
        <ErrorState message="Network timeout" onRetry={onRetry} />
        <UnauthorizedState
          requiredRoleLabel="Project Manager"
          currentRoleLabel="Team Member"
          fallbackHref="/member"
        />
      </div>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Loading test...');
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Network timeout')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Unauthorized Workspace Access')).toBeInTheDocument();
  });

  it('renders Dialog and DataTable cleanly', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <>
        <Dialog open onClose={onClose} title="Create Item">
          <p>Dialog body</p>
        </Dialog>
        <DataTable
          columns={[{ key: 'name', header: 'Name', render: (r: { id: string; name: string }) => r.name }]}
          data={[{ id: '1', name: 'Alpha Project' }]}
          rowKey={(r) => r.id}
        />
      </>,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Alpha Project')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close dialog/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
