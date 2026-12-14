const resolvedAdapterMode =
  process.env.NEXT_PUBLIC_DATA_ADAPTER ??
  (process.env.NODE_ENV === 'test' ? 'mock' : 'api');

export const APP_CONFIG = {
  name: process.env.NEXT_PUBLIC_APP_NAME || 'WorkSphere',
  assessmentLabel:
    resolvedAdapterMode === 'mock'
      ? 'Assessment 01 · Mock Adapter Mode'
      : 'WorkSphere Full-Stack · Live API Mode',
  defaultAiEnabled: process.env.NEXT_PUBLIC_AI_ASSISTANT_ENABLED !== 'false',
  dataAdapterMode: resolvedAdapterMode as 'mock' | 'api',
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1',
} as const;
