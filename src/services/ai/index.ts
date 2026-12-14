import { APP_CONFIG } from '@/config/app';
import type { AiServiceProvider } from './ai-adapter';
import { HttpAiProvider } from './http-ai-provider';
import { aiService as mockAiService } from './mock-ai-provider';

export const aiService: AiServiceProvider =
  APP_CONFIG.dataAdapterMode === 'mock'
    ? mockAiService
    : new HttpAiProvider();
