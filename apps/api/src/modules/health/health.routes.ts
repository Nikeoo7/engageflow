import { Router } from 'express';
import { healthResponseSchema } from '@engageflow/contracts';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  // Parsing our own response keeps the endpoint honest to the shared contract.
  res.json(healthResponseSchema.parse({ status: 'ok', time: new Date().toISOString() }));
});
