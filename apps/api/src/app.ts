import express, { type Express } from 'express';
import { healthRouter } from './modules/health/health.routes.js';
import type { Logger } from './logger.js';
import { createErrorHandler, notFoundHandler } from './shared/http/error-handler.js';
import { requestLogger } from './shared/http/request-logger.js';

/**
 * Builds the Express app without starting it, so tests can call it directly.
 * Order matters: logging first, body parsing, routes, then not-found and errors last.
 */
export function createApp({ logger }: { logger: Logger }): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestLogger(logger));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRouter);

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
