import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logEvent } from '../utils/logger';

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
    }
  }
}

export function requestContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header('x-request-id');
  const correlationId = incoming && incoming.trim().length > 0 ? incoming.trim() : randomUUID();
  req.correlationId = correlationId;
  res.setHeader('X-Request-Id', correlationId);

  const startedAt = Date.now();
  res.on('finish', () => {
    logEvent('info', 'http_request', {
      correlationId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
    });
  });

  next();
}
