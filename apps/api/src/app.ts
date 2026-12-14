import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { PrismaClient } from './db/prisma.js';
import { AuthRepository } from './modules/auth/auth.repository.js';
import type { AuthRateLimits } from './modules/auth/auth.rate-limits.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createRefreshCookie } from './modules/auth/refresh-cookie.js';
import { RefreshTokenRepository } from './modules/auth/refresh-token.repository.js';
import type { PasswordHasher } from './modules/auth/password-hasher.js';
import type { TokenService } from './modules/auth/token-service.js';
import { WorkspaceRepository } from './modules/workspaces/workspace.repository.js';
import { createWorkspaceRouter } from './modules/workspaces/workspace.routes.js';
import { WorkspaceService } from './modules/workspaces/workspace.service.js';
import { LiveVisitorsService } from './modules/tracking/live-visitors.service.js';
import { TrackingRepository } from './modules/tracking/tracking.repository.js';
import { RuleRepository } from './modules/rules/rule.repository.js';
import { createRuleRouter } from './modules/rules/rule.routes.js';
import { RuleService } from './modules/rules/rule.service.js';
import { healthRouter } from './modules/health/health.routes.js';
import type { Logger } from './logger.js';
import { createErrorHandler, notFoundHandler } from './shared/http/error-handler.js';
import { requestLogger } from './shared/http/request-logger.js';

export interface AppDependencies {
  logger: Logger;
  prisma: PrismaClient;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
  /** True in production: the refresh cookie then needs `Secure` and `SameSite=None`. */
  secureCookies: boolean;
  /** Dashboard origins allowed to call the API from a browser. */
  corsOrigins: string[];
  authRateLimits: AuthRateLimits;
  /** How many reverse proxies sit in front of the API (0 locally, 1 on Render). */
  trustProxy: number;
}

/**
 * Builds the Express app without starting it, so tests can call it directly.
 * All dependencies are passed in (the "composition root" is server.ts), which
 * lets tests swap in a cheaper password hasher or a test database.
 * Order matters: logging first, body parsing, routes, then not-found and errors last.
 */
export function createApp({
  logger,
  prisma,
  passwordHasher,
  tokenService,
  secureCookies,
  corsOrigins,
  authRateLimits,
  trustProxy,
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  // Behind a proxy every request seems to come from the proxy. This makes req.ip the real
  // client, which per-IP rate limits depend on.
  app.set('trust proxy', trustProxy);

  app.use(helmet());
  // `credentials: true` lets the browser send and receive the refresh cookie.
  app.use(cors({ origin: corsOrigins, credentials: true, maxAge: 600 }));
  app.use(requestLogger(logger));
  app.use(express.json({ limit: '100kb' }));

  const authService = new AuthService(
    new AuthRepository(prisma),
    new RefreshTokenRepository(prisma),
    passwordHasher,
    tokenService,
  );

  const workspaceService = new WorkspaceService(new WorkspaceRepository(prisma));

  app.use(healthRouter);
  app.use(
    '/auth',
    createAuthRouter(
      authService,
      tokenService,
      createRefreshCookie({ secure: secureCookies }),
      corsOrigins,
      authRateLimits,
    ),
  );
  app.use(
    '/workspaces',
    createWorkspaceRouter(
      workspaceService,
      tokenService,
      new LiveVisitorsService(new TrackingRepository(prisma)),
      createRuleRouter(new RuleService(new RuleRepository(prisma))),
    ),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
