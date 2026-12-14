import { APP_CONFIG } from '@/config/app';

const TOKEN_STORAGE_KEY = 'worksphere.auth.tokens.v1';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.name = 'ApiRequestError';
  }
}

export function getStoredTokens(): StoredTokens | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredTokens;
    if (!parsed?.accessToken || !parsed?.refreshToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens: StoredTokens): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  }
}

export function clearStoredTokens(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

let refreshPromise: Promise<StoredTokens | null> | null = null;

async function refreshSessionTokens(): Promise<StoredTokens | null> {
  if (refreshPromise) return refreshPromise;
  const current = getStoredTokens();
  if (!current?.refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${APP_CONFIG.apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      if (!res.ok) {
        clearStoredTokens();
        return null;
      }
      const data = (await res.json()) as { accessToken: string; refreshToken: string };
      const next = { accessToken: data.accessToken, refreshToken: data.refreshToken };
      setStoredTokens(next);
      return next;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; isFormData?: boolean } = {},
): Promise<T> {
  const { skipAuth = false, isFormData = false, headers: customHeaders, ...rest } = options;

  const buildHeaders = (accessToken?: string): Record<string, string> => {
    const base: Record<string, string> = {};
    if (!isFormData) {
      base['Content-Type'] = 'application/json';
    }
    if (!skipAuth && accessToken) {
      base.Authorization = `Bearer ${accessToken}`;
    }
    if (customHeaders && typeof customHeaders === 'object' && !Array.isArray(customHeaders)) {
      Object.assign(base, customHeaders as Record<string, string>);
    }
    return base;
  };

  const tokens = skipAuth ? null : getStoredTokens();
  let res = await fetch(`${APP_CONFIG.apiBaseUrl}${path}`, {
    ...rest,
    headers: buildHeaders(tokens?.accessToken),
  });

  if (res.status === 401 && !skipAuth && tokens?.refreshToken) {
    const refreshed = await refreshSessionTokens();
    if (refreshed) {
      res = await fetch(`${APP_CONFIG.apiBaseUrl}${path}`, {
        ...rest,
        headers: buildHeaders(refreshed.accessToken),
      });
    }
  }

  if (!res.ok) {
    let code = 'API_ERROR';
    let message = `Request failed (${res.status}).`;
    let details: unknown;
    try {
      const errBody = (await res.json()) as {
        error?: { code?: string; message?: string; details?: unknown };
      };
      if (errBody?.error) {
        code = errBody.error.code ?? code;
        message = errBody.error.message ?? message;
        details = errBody.error.details;
      }
    } catch {
      // Fallback to default message
    }
    throw new ApiRequestError(res.status, code, message, details);
  }

  return (await res.json()) as T;
}
