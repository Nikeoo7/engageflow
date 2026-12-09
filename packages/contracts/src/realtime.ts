import { z } from 'zod';
import { apiErrorSchema } from './errors.js';

/**
 * Defines a typed real-time event.
 *
 * Every socket event shares one envelope:
 * - `id`     client-generated UUID, used to detect duplicates after a retry
 * - `type`   the event name, fixed per event
 * - `sentAt` ISO timestamp from the sender's clock (informational only)
 * - `payload` event-specific data, validated by the schema you pass in
 */
export function defineEvent<TType extends string, TPayload extends z.ZodType>(
  type: TType,
  payload: TPayload,
) {
  return z.object({
    id: z.uuid(),
    type: z.literal(type),
    sentAt: z.iso.datetime(),
    payload,
  });
}

/**
 * Acknowledgement the server returns for a client event: either success, or a
 * typed error. Clients retry with the same event `id`; the server must treat a
 * repeated `id` as already processed.
 */
export const ackSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), error: apiErrorSchema }),
]);
export type Ack = z.infer<typeof ackSchema>;
