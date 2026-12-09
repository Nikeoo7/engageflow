import { z } from 'zod';

/** Response of `GET /health`, used by deployments and uptime checks. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  time: z.iso.datetime(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
