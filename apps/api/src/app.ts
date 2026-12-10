import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { PrismaClient } from './db/prisma.js';
import { AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createRefreshCookie } from './modules/auth/refresh-cookie.js';
import { RefreshTokenRepository } from './modules/auth/refresh-token.repository.js';
import type { PasswordHasher } from './modules/auth/password-hasher.js';
import type { TokenService } from './modules/auth/token-service.js';
import { WorkspaceRepository } from './modules/workspaces/workspace.repository.js';
import { createWorkspaceRouter } from './modules/workspaces/workspace.routes.js';
import { WorkspaceService } from './modules/workspaces/workspace.service.js';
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
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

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
    ),
  );
  app.use('/workspaces', createWorkspaceRouter(workspaceService, tokenService));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
