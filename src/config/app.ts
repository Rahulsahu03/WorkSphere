export const APP_CONFIG = {
  name: process.env.NEXT_PUBLIC_APP_NAME || 'WorkSphere',
  assessmentLabel: 'Assessment 01 · Frontend Architecture (Mock Mode)',
  defaultAiEnabled: process.env.NEXT_PUBLIC_AI_ASSISTANT_ENABLED !== 'false',
  dataAdapterMode: process.env.NEXT_PUBLIC_DATA_ADAPTER || 'mock',
} as const;
