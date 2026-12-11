import type { Server as HttpServer } from 'node:http';
import type { Server } from 'socket.io';
import type { PrismaClient } from '../db/prisma.js';
import type { Logger } from '../logger.js';
import type { EventLimit } from '../modules/tracking/event-limiter.js';
import { registerAgentNamespace } from '../modules/tracking/agent.gateway.js';
import { createSocketPublisher } from '../modules/tracking/socket-publisher.js';
import type { TokenService } from '../modules/auth/token-service.js';
import { WorkspaceRepository } from '../modules/workspaces/workspace.repository.js';
import { WorkspaceService } from '../modules/workspaces/workspace.service.js';
import { TrackingRepository } from '../modules/tracking/tracking.repository.js';
import { registerVisitorNamespace } from '../modules/tracking/tracking.gateway.js';
import { TrackingService, type TrackingPublisher } from '../modules/tracking/tracking.service.js';
import { createSocketServer } from './socket-server.js';

export interface RealtimeOptions {
  prisma: PrismaClient;
  logger: Logger;
  /** Checks the dashboard's access token when it connects to /agent. */
  tokenService: TokenService;
  /** Where "visitor updated" and "visitor left" are announced. Defaults to the /agent sockets. */
  publisher?: TrackingPublisher;
  disconnectGraceMs?: number;
  eventLimit?: EventLimit;
}

export interface Realtime {
  io: Server;
  trackingService: TrackingService;
  /** Stops timers, disconnects all sockets and closes the HTTP server. */
  close(): Promise<void>;
}

/** Attaches the real-time server to the HTTP server. Used by server.ts and by the tests. */
export function createRealtime(httpServer: HttpServer, options: RealtimeOptions): Realtime {
  const io = createSocketServer(httpServer);

  const trackingService = new TrackingService(
    new TrackingRepository(options.prisma),
    options.publisher ?? createSocketPublisher(io),
    {
      logger: options.logger,
      ...(options.disconnectGraceMs !== undefined
        ? { disconnectGraceMs: options.disconnectGraceMs }
        : {}),
    },
  );
  registerVisitorNamespace(io, trackingService, options.logger, options.eventLimit);
  registerAgentNamespace(io, {
    tokens: options.tokenService,
    workspaces: new WorkspaceService(new WorkspaceRepository(options.prisma)),
    logger: options.logger,
  });

  return {
    io,
    trackingService,
    async close() {
      trackingService.dispose();
      await io.close();
    },
  };
}
