import type { Express } from 'express';
import type { PrismaClient } from '../db/prisma.js';
import { createApp } from '../app.js';
import { createLogger } from '../logger.js';
import type { AuthRateLimits } from '../modules/auth/auth.rate-limits.js';
import { createScryptHasher } from '../modules/auth/password-hasher.js';
import { TokenService } from '../modules/auth/token-service.js';

export const TEST_ORIGIN = 'http://localhost:5173';
/** So high that ordinary tests never trip it. The rate-limit tests pass their own. */
const RELAXED = { windowMs: 60_000, limit: 100_000 };

export const TEST_JWT_SECRET = 'a-test-secret-that-is-at-least-32-chars-long';

/** The real app wired with a cheap password hasher so tests stay fast. */
export function createTestApp(
  prisma: PrismaClient,
  options: { secureCookies?: boolean; rateLimits?: Partial<AuthRateLimits> } = {},
): Express {
  return createApp({
    logger: createLogger('silent'),
    prisma,
    passwordHasher: createScryptHasher({ N: 1024, r: 8, p: 1 }),
    tokenService: new TokenService(TEST_JWT_SECRET),
    secureCookies: options.secureCookies ?? false,
    corsOrigins: [TEST_ORIGIN],
    authRateLimits: {
      login: RELAXED,
      register: RELAXED,
      refresh: RELAXED,
      ...options.rateLimits,
    },
    trustProxy: 0,
  });
}
