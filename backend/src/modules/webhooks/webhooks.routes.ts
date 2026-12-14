import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import type { DbClient } from '../../db/client';
import { validateBody } from '../../middleware/validate';
import { verifyHmacSignature } from '../../utils/crypto';
import { UnauthorizedError } from '../../utils/errors';

const webhookPayloadSchema = z.object({
  provider: z.enum(['calendar', 'billing', 'github']),
  externalEventId: z.string().min(3).max(120),
  eventType: z.string().min(2).max(80),
  organizationId: z.string().optional(),
  data: z.record(z.unknown()).optional().default({}),
});

/**
 * Signed & idempotent third-party webhook receiver (Assessment 08).
 * Verifies X-Webhook-Signature HMAC-SHA256 and deduplicates repeated deliveries.
 */
export function createWebhooksRouter(db: DbClient): Router {
  const router = Router();

  router.post('/events', validateBody(webhookPayloadSchema), async (req, res, next) => {
    try {
      const signature = req.header('x-webhook-signature') ?? '';
      const rawBody =
        (req as typeof req & { rawBody?: string }).rawBody ?? JSON.stringify(req.body);
      const valid = signature
        ? verifyHmacSignature(rawBody, signature, env.WEBHOOK_SIGNING_SECRET)
        : false;

      if (!valid) {
        throw new UnauthorizedError('Invalid or missing X-Webhook-Signature.');
      }

      const existing = await db.query<{ id: string }>(
        'SELECT id FROM webhook_events WHERE provider = $1 AND external_event_id = $2',
        [req.body.provider, req.body.externalEventId],
      );

      if (existing.rowCount > 0) {
        res.status(200).json({
          accepted: true,
          deduplicated: true,
          webhookEventId: existing.rows[0].id,
        });
        return;
      }

      const id = `WHK-${randomUUID().slice(0, 8)}`;
      await db.query(
        `INSERT INTO webhook_events (id, provider, external_event_id, signature_valid, payload_json, status)
         VALUES ($1, $2, $3, TRUE, $4, 'processed')`,
        [id, req.body.provider, req.body.externalEventId, JSON.stringify(req.body)],
      );

      res.status(202).json({
        accepted: true,
        deduplicated: false,
        webhookEventId: id,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
