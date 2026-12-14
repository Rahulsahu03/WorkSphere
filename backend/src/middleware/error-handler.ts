import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors';
import { logEvent } from '../utils/logger';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} does not exist.`,
      requestId: req.correlationId ?? 'unknown',
    },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.correlationId ?? 'unknown';

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logEvent('error', 'app_error', {
        requestId,
        code: err.code,
        message: err.message,
      });
    }
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId,
      },
    });
    return;
  }

  // Handle Multer upload errors cleanly without leaking stack traces
  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string' &&
    (err as { code: string }).code.startsWith('LIMIT_')
  ) {
    res.status(400).json({
      error: {
        code: 'UPLOAD_LIMIT_EXCEEDED',
        message: 'Uploaded file exceeds allowed size or count limits.',
        requestId,
      },
    });
    return;
  }

  logEvent('error', 'unhandled_error', {
    requestId,
    message: err instanceof Error ? err.message : 'Unknown error',
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal error occurred. Please reference the request ID.',
      requestId,
    },
  });
}
