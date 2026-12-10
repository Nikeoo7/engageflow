import type { Express } from 'express';
import type { PrismaClient } from '../db/prisma.js';
import { createApp } from '../app.js';
import { createLogger } from '../logger.js';
import { createScryptHasher } from '../modules/auth/password-hasher.js';
import { TokenService } from '../modules/auth/token-service.js';

export const TEST_ORIGIN = 'http://localhost:5173';
export const TEST_JWT_SECRET = 'a-test-secret-that-is-at-least-32-chars-long';

/** The real app wired with a cheap password hasher so tests stay fast. */
export function createTestApp(
  prisma: PrismaClient,
  options: { secureCookies?: boolean } = {},
): Express {
  return createApp({
    logger: createLogger('silent'),
    prisma,
    passwordHasher: createScryptHasher({ N: 1024, r: 8, p: 1 }),
    tokenService: new TokenService(TEST_JWT_SECRET),
    secureCookies: options.secureCookies ?? false,
    corsOrigins: [TEST_ORIGIN],
  });
}
