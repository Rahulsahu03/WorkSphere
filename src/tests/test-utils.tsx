import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { AiAssistantProvider } from '@/providers/ai-provider';
import { AuthProvider } from '@/providers/auth-provider';
import type { AiServiceProvider } from '@/services/ai/ai-adapter';
import { MockAiProvider } from '@/services/ai/mock-ai-provider';
import { SEED_DEMO_USERS } from '@/services/mock/seed-data';
import type { UserRole, UserSession } from '@/types/auth';

export function getSeedUserByRole(role: UserRole): UserSession {
  const found = SEED_DEMO_USERS.find((u) => u.role === role);
  if (!found) {
    throw new Error(`Missing seed user for role ${role}`);
  }
  return found;
}

export interface TestRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  user?: UserSession | null;
  aiEnabled?: boolean;
  aiProvider?: AiServiceProvider;
}

export function renderWithProviders(
  ui: ReactElement,
  {
    user = getSeedUserByRole('project_manager'),
    aiEnabled = true,
    aiProvider = new MockAiProvider({ chunkDelayMs: 2, initialDelayMs: 10 }),
    ...options
  }: TestRenderOptions = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthProvider initialUser={user}>
          <AiAssistantProvider provider={aiProvider} initialEnabled={aiEnabled}>
            {children}
          </AiAssistantProvider>
        </AuthProvider>
      </QueryClientProvider>
    );
  }

  return render(ui, { wrapper: Wrapper, ...options });
}
