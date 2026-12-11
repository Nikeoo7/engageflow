import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';
import { createLogger } from './logger.js';
import { DEFAULT_AUTH_RATE_LIMITS } from './modules/auth/auth.rate-limits.js';
import { createScryptHasher } from './modules/auth/password-hasher.js';
import { TokenService } from './modules/auth/token-service.js';

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const prisma = createPrismaClient(env.DATABASE_URL);

// Fail fast: there is no point starting the server if the database is unreachable.
try {
  await prisma.$queryRaw`SELECT 1`;
  logger.info('Database connection OK');
} catch (err) {
  logger.fatal({ err }, 'Cannot connect to the database');
  process.exit(1);
}

const app = createApp({
  logger,
  prisma,
  passwordHasher: createScryptHasher(),
  tokenService: new TokenService(env.JWT_ACCESS_SECRET),
  secureCookies: env.NODE_ENV === 'production',
  corsOrigins: env.CORS_ORIGINS,
  authRateLimits: DEFAULT_AUTH_RATE_LIMITS,
  trustProxy: env.TRUST_PROXY,
});

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, 'API listening');
});

// Stop accepting new connections, let in-flight requests finish, then close the database.
function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close((err) => {
    void prisma.$disconnect().finally(() => process.exit(err ? 1 : 0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
