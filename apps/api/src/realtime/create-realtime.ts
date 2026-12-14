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
import {
  InterventionEngine,
  noopNotifier,
  type InterventionNotifier,
} from '../modules/rules/intervention.engine.js';
import { InterventionRepository } from '../modules/rules/intervention.repository.js';
import { DEFAULT_RULES_TTL_MS, RuleCache } from '../modules/rules/rule-cache.js';
import { RuleRepository } from '../modules/rules/rule.repository.js';
import type { SpacingConfig } from '../modules/rules/spacing.js';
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
  /** How the rule engine hands a message to a visitor's browser. Defaults to nobody (task 4.4). */
  notifier?: InterventionNotifier;
  /** Timing of the rule engine. Tests shorten these. */
  rules?: { cacheTtlMs?: number; spacing?: SpacingConfig };
}

export interface Realtime {
  io: Server;
  trackingService: TrackingService;
  engine: InterventionEngine;
  /** Stops timers, disconnects all sockets and closes the HTTP server. */
  close(): Promise<void>;
}

/** Attaches the real-time server to the HTTP server. Used by server.ts and by the tests. */
export function createRealtime(httpServer: HttpServer, options: RealtimeOptions): Realtime {
  const io = createSocketServer(httpServer);

  const trackingRepository = new TrackingRepository(options.prisma);
  const ruleRepository = new RuleRepository(options.prisma);
  const engine = new InterventionEngine({
    rules: new RuleCache(
      (workspaceId) => ruleRepository.listEnabled(workspaceId),
      options.rules?.cacheTtlMs ?? DEFAULT_RULES_TTL_MS,
    ),
    interventions: new InterventionRepository(options.prisma),
    tracking: trackingRepository,
    notifier: options.notifier ?? noopNotifier,
    ...(options.rules?.spacing ? { spacing: options.rules.spacing } : {}),
  });

  const trackingService = new TrackingService(
    trackingRepository,
    options.publisher ?? createSocketPublisher(io),
    {
      logger: options.logger,
      ...(options.disconnectGraceMs !== undefined
        ? { disconnectGraceMs: options.disconnectGraceMs }
        : {}),
      onActivity: (ctx) => engine.evaluate(ctx),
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
    engine,
    async close() {
      trackingService.dispose();
      await io.close();
    },
  };
}
