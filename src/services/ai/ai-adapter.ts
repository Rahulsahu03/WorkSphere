import type {
  AiFormAssistRequest,
  AiFormAssistSuggestion,
  AiMessage,
  AiRequestContext,
  AiStreamChunk,
} from '@/types/ai';

export interface AiStreamParams {
  prompt: string;
  context: AiRequestContext;
  history: AiMessage[];
  signal?: AbortSignal;
  simulateFailure?: boolean;
}

export interface AiFormAssistOptions {
  signal?: AbortSignal;
  simulateFailure?: boolean;
}

/**
 * Provider-independent AI service boundary.
 * Assessment 01 uses a deterministic mock provider; Assessment 02+ can swap
 * in a backend-proxied LLM/FastAPI adapter without changing UI components.
 */
export interface AiServiceProvider {
  readonly providerId: string;
  readonly displayName: string;
  streamChat(params: AiStreamParams): AsyncGenerator<AiStreamChunk, void, unknown>;
  assistForm(
    request: AiFormAssistRequest,
    options?: AiFormAssistOptions,
  ): Promise<AiFormAssistSuggestion>;
}
