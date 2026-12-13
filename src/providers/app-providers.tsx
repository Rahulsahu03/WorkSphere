'use client';

import type { ReactNode } from 'react';
import { AiAssistantProvider } from './ai-provider';
import { AuthProvider } from './auth-provider';
import { QueryProvider } from './query-provider';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <AuthProvider>
        <AiAssistantProvider>{children}</AiAssistantProvider>
      </AuthProvider>
    </QueryProvider>
  );
}
