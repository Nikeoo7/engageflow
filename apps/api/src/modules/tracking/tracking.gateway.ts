import { visitorHandshakeSchema, type Ack } from '@engageflow/contracts';
import type { Server, Socket } from 'socket.io';
import type { Logger } from '../../logger.js';
import { AppError } from '../../shared/errors.js';
import { createEventLimiter, DEFAULT_EVENT_LIMIT, type EventLimit } from './event-limiter.js';
import type { TrackingService, VisitorContext } from './tracking.service.js';

/** Checks the handshake and lets the service decide whether this widget may connect. */
async function authenticate(socket: Socket, service: TrackingService): Promise<VisitorContext> {
  const handshake = visitorHandshakeSchema.safeParse(socket.handshake.auth);
  if (!handshake.success) throw new AppError('VALIDATION_ERROR', 'Invalid handshake');
  return service.connect(handshake.data, socket.handshake.headers['user-agent']);
}

/** The client sees this as a `connect_error` with `message` and `data.code`. */
function toHandshakeError(err: unknown, logger: Logger): Error {
  if (err instanceof AppError) {
    return Object.assign(new Error(err.message), { data: { code: err.code } });
  }
  logger.error({ err }, 'Visitor handshake failed');
  return Object.assign(new Error('Something went wrong'), { data: { code: 'INTERNAL_ERROR' } });
}

/**
 * The widget's door into the server: namespace `/visitor`. This file only translates between
 * Socket.IO and the service. The rules live in TrackingService.
 */
export function registerVisitorNamespace(
  io: Server,
  service: TrackingService,
  logger: Logger,
  eventLimit: EventLimit = DEFAULT_EVENT_LIMIT,
): void {
  const visitors = io.of('/visitor');

  visitors.use((socket, next) => {
    authenticate(socket, service).then(
      (ctx) => {
        socket.data.visitor = ctx;
        next();
      },
      (err: unknown) => next(toHandshakeError(err, logger)),
    );
  });

  visitors.on('connection', (socket) => {
    const ctx = socket.data.visitor as VisitorContext;
    const allow = createEventLimiter(eventLimit);
    // Events from one connection are handled one after another, so a page view
    // sent first is saved first even though each save is asynchronous.
    let queue: Promise<void> = Promise.resolve();

    socket.on('event', (raw: unknown, ack?: unknown) => {
      queue = queue
        .then(async () => {
          const result: Ack = allow()
            ? await service.handleEvent(ctx, raw)
            : { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many events' } };
          if (typeof ack === 'function') ack(result);
        })
        .catch((err: unknown) => logger.error({ err }, 'Visitor event handler failed'));
    });

    socket.on('disconnect', () => service.disconnect(ctx));
  });
}
