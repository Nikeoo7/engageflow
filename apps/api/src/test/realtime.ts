import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { LiveVisitor } from '@engageflow/contracts';
import type { PrismaClient } from '../db/prisma.js';
import { createLogger } from '../logger.js';
import type { EventLimit } from '../modules/tracking/event-limiter.js';
import type { TrackingPublisher } from '../modules/tracking/tracking.service.js';
import { TokenService } from '../modules/auth/token-service.js';
import { TEST_JWT_SECRET } from './app.js';
import { createRealtime } from '../realtime/create-realtime.js';

/** A publisher that writes down what it was told, so tests can check the announcements. */
export function createRecordingPublisher() {
  const updated: { workspaceId: string; visitor: LiveVisitor }[] = [];
  const left: { workspaceId: string; sessionId: string }[] = [];
  const publisher: TrackingPublisher = {
    visitorUpdated: (workspaceId, visitor) => {
      updated.push({ workspaceId, visitor });
    },
    visitorLeft: (workspaceId, sessionId) => {
      left.push({ workspaceId, sessionId });
    },
  };
  return { publisher, updated, left };
}

/** Starts the real Socket.IO server on a free port. A short grace period keeps tests fast. */
export async function startTestRealtime(
  prisma: PrismaClient,
  options: {
    disconnectGraceMs?: number;
    eventLimit?: EventLimit;
    /** Use the real publisher, so /agent sockets receive updates. Otherwise they are only recorded. */
    broadcast?: boolean;
  } = {},
) {
  const httpServer = createServer();
  const recorder = createRecordingPublisher();
  const realtime = createRealtime(httpServer, {
    prisma,
    logger: createLogger('silent'),
    tokenService: new TokenService(TEST_JWT_SECRET),
    ...(options.broadcast ? {} : { publisher: recorder.publisher }),
    disconnectGraceMs: options.disconnectGraceMs ?? 50,
    eventLimit: options.eventLimit,
  });
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    updated: recorder.updated,
    left: recorder.left,
    close: () => realtime.close(),
  };
}
