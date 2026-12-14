import { APP_CONFIG } from '@/config/app';
import { apiFetch, getStoredTokens } from '@/services/api/api-client';
import type {
  AiFormAssistRequest,
  AiFormAssistSuggestion,
  AiStreamChunk,
} from '@/types/ai';
import type {
  AiFormAssistOptions,
  AiServiceProvider,
  AiStreamParams,
} from './ai-adapter';

export class HttpAiProvider implements AiServiceProvider {
  readonly providerId = 'server-ai-gateway';
  readonly displayName = 'WorkSphere Server AI Gateway';

  async *streamChat(params: AiStreamParams): AsyncGenerator<AiStreamChunk, void, unknown> {
    const tokens = getStoredTokens();
    const response = await fetch(`${APP_CONFIG.apiBaseUrl}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tokens?.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : {}),
      },
      body: JSON.stringify({
        prompt: params.prompt,
        stream: true,
        simulateFailure: Boolean(params.simulateFailure),
      }),
      signal: params.signal,
    });

    if (!response.ok) {
      let message =
        'AI assistant provider is temporarily unavailable. Core projects and tasks remain usable.';
      try {
        const err = (await response.json()) as { error?: { message?: string } };
        if (err?.error?.message) message = err.error.message;
      } catch {
        // Keep safe message
      }
      throw new Error(message);
    }

    if (!response.body) {
      const json = (await response.json()) as {
        content: string;
        sources?: AiStreamChunk['sources'];
        explanation?: string;
        isSuggestion?: boolean;
      };
      yield {
        delta: json.content,
        done: true,
        sources: json.sources,
        explanation: json.explanation,
        isSuggestion: json.isSuggestion,
      };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const parsed = JSON.parse(trimmed) as AiStreamChunk;
        yield parsed;
      }
    }

    if (buffer.trim()) {
      yield JSON.parse(buffer.trim()) as AiStreamChunk;
    }
  }

  async assistForm(
    request: AiFormAssistRequest,
    options?: AiFormAssistOptions,
  ): Promise<AiFormAssistSuggestion> {
    return apiFetch<AiFormAssistSuggestion>('/ai/form-assist', {
      method: 'POST',
      body: JSON.stringify({
        formType: request.formType,
        titleHint: request.titleHint,
        simulateFailure: Boolean(options?.simulateFailure),
      }),
      signal: options?.signal,
    });
  }
}
