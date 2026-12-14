import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DB_MODE: z.enum(['postgres', 'pgmem']).default(process.env.DATABASE_URL ? 'postgres' : 'pgmem'),
  DATABASE_URL: z.string().optional(),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-access-secret-change-in-production-min-32-chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-refresh-secret-change-in-production-min-32-chars'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  REDIS_URL: z.string().optional(),
  ANALYTICS_SERVICE_URL: z.string().default('http://localhost:8000'),
  SERVICE_SHARED_SECRET: z.string().default('dev-internal-service-token-change-in-production'),
  AI_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  AI_PROVIDER: z.enum(['mock', 'openai_compatible']).default('mock'),
  AI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  AI_MODEL: z.string().default('gpt-4o-mini'),
  AI_API_KEY: z.string().optional(),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  UPLOAD_DIR: z.string().default(path.resolve(process.cwd(), 'uploads')),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  WEBHOOK_SIGNING_SECRET: z.string().default('dev-webhook-hmac-secret-change-in-production'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(): AppEnv {
  return envSchema.parse(process.env);
}

export const env = loadEnv();
