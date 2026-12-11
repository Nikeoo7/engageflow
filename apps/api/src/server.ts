import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';
import { createLogger } from './logger.js';
import { DEFAULT_AUTH_RATE_LIMITS } from './modules/auth/auth.rate-limits.js';
import { createScryptHasher } from './modules/auth/password-hasher.js';
import { TokenService } from './modules/auth/token-service.js';
import { createRealtime } from './realtime/create-realtime.js';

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

const tokenService = new TokenService(env.JWT_ACCESS_SECRET);

const app = createApp({
  logger,
  prisma,
  passwordHasher: createScryptHasher(),
  tokenService,
  secureCookies: env.NODE_ENV === 'production',
  corsOrigins: env.CORS_ORIGINS,
  authRateLimits: DEFAULT_AUTH_RATE_LIMITS,
  trustProxy: env.TRUST_PROXY,
});

// Express and Socket.IO share one HTTP server and one port.
const httpServer = createServer(app);
const realtime = createRealtime(httpServer, { prisma, logger, tokenService });

httpServer.listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, 'API listening');
});

// Close sockets and stop accepting connections, then close the database.
function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  realtime.close().then(
    () => void prisma.$disconnect().finally(() => process.exit(0)),
    (err: unknown) => {
      logger.error({ err }, 'Error while shutting down');
      void prisma.$disconnect().finally(() => process.exit(1));
    },
  );
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
