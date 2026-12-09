import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './logger.js';

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const app = createApp({ logger });

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, 'API listening');
});

// Stop accepting new connections and let in-flight requests finish before exiting.
function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close((err) => process.exit(err ? 1 : 0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
