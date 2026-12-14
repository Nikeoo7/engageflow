import { trackerEventSchema } from '@engageflow/contracts';
import type { Ack, ErrorCode, LiveVisitor, VisitorHandshake } from '@engageflow/contracts';
import type { Logger } from '../../logger.js';
import { AppError } from '../../shared/errors.js';
import type { TrackingRepository } from './tracking.repository.js';

const MAX_USER_AGENT_LENGTH = 255;

/**
 * After the last connection of a visit closes, wait this long before ending the visit.
 * On an ordinary multi-page website every page load closes one connection and opens another
 * a moment later, and that must not look like "left, then came back".
 */
const DEFAULT_DISCONNECT_GRACE_MS = 8_000;

/** The server's id for the workspace and the visit that one widget connection belongs to. */
export interface VisitorContext {
  workspaceId: string;
  sessionId: string;
}

/**
 * How this service tells the rest of the system that something changed. The dashboard side
 * (task 3.3) implements it; until then nothing listens.
 */
export interface TrackingPublisher {
  visitorUpdated(workspaceId: string, visitor: LiveVisitor): void;
  visitorLeft(workspaceId: string, sessionId: string): void;
}

export const noopPublisher: TrackingPublisher = {
  visitorUpdated: () => undefined,
  visitorLeft: () => undefined,
};

export interface TrackingServiceOptions {
  logger: Logger;
  disconnectGraceMs?: number;
  now?: () => Date;
  /**
   * Called (without waiting for it) after a visitor opens a new page and after each heartbeat.
   * The rule engine uses it to check whether a message should be sent. A failure here is logged
   * and never affects the visitor's acknowledgement.
   */
  onActivity?: (ctx: VisitorContext) => Promise<unknown>;
}

/** What the service remembers (in memory) about a visit that currently has open connections. */
interface PresenceState {
  connections: number;
  idle: boolean;
  endTimer: ReturnType<typeof setTimeout> | undefined;
}

function failure(code: ErrorCode, message: string): Ack {
  return { ok: false, error: { code, message } };
}

/** The rules of visitor tracking. It knows nothing about Socket.IO, so it is easy to test. */
export class TrackingService {
  private readonly presence = new Map<string, PresenceState>();
  private readonly logger: Logger;
  private readonly graceMs: number;
  private readonly now: () => Date;
  private readonly onActivity: TrackingServiceOptions['onActivity'];

  constructor(
    private readonly repo: TrackingRepository,
    private readonly publisher: TrackingPublisher,
    options: TrackingServiceOptions,
  ) {
    this.logger = options.logger;
    this.graceMs = options.disconnectGraceMs ?? DEFAULT_DISCONNECT_GRACE_MS;
    this.now = options.now ?? (() => new Date());
    this.onActivity = options.onActivity;
  }

  /** A widget connected. Finds its workspace, starts or resumes its visit and announces it. */
  async connect(
    handshake: VisitorHandshake,
    userAgent: string | undefined,
  ): Promise<VisitorContext> {
    const workspaceId = await this.repo.findWorkspaceIdByPublicKey(handshake.publicKey);
    if (!workspaceId) throw new AppError('UNAUTHENTICATED', 'Unknown workspace key');

    const { sessionId } = await this.repo.startOrResumeSession({
      workspaceId,
      anonymousId: handshake.anonymousId,
      clientSessionId: handshake.sessionId,
      userAgent: userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
      referrer: handshake.referrer ?? null,
      now: this.now(),
    });
    const visitor = await this.repo.findSession(workspaceId, sessionId);

    // Everything above can fail and reject the connection. Only now do we count it.
    const state = this.presence.get(sessionId) ?? {
      connections: 0,
      idle: false,
      endTimer: undefined,
    };
    clearTimeout(state.endTimer); // came back within the grace period
    state.endTimer = undefined;
    state.connections += 1;
    state.idle = visitor?.idle ?? false;
    this.presence.set(sessionId, state);

    if (visitor) this.publisher.visitorUpdated(workspaceId, visitor);
    return { workspaceId, sessionId };
  }

  /** One event from a widget. Always answers with an ack, never throws. */
  async handleEvent(ctx: VisitorContext, raw: unknown): Promise<Ack> {
    const parsed = trackerEventSchema.safeParse(raw);
    if (!parsed.success) return failure('VALIDATION_ERROR', 'Invalid event');
    const event = parsed.data;
    const now = this.now();

    try {
      if (event.type === 'heartbeat') {
        const idle = event.payload.idle;
        const touched = await this.repo.touchSession({ ...ctx, idle, now });
        if (!touched) return failure('NOT_FOUND', 'Session not found');
        const state = this.presence.get(ctx.sessionId);
        if (state && state.idle !== idle) {
          state.idle = idle;
          await this.publishUpdate(ctx);
        }
        this.runOnActivity(ctx);
        return { ok: true };
      }

      const { path } = event.payload;
      const result = await this.repo.recordEvent({
        ...ctx,
        clientEventId: event.id,
        type: event.type === 'page_view' ? 'PAGE_VIEW' : 'CLICK',
        path,
        data:
          event.type === 'click'
            ? {
                tag: event.payload.tag,
                ...(event.payload.label ? { label: event.payload.label } : {}),
              }
            : undefined,
        sentAt: new Date(event.sentAt),
        now,
      });
      // A retry (isNew false) is acknowledged but announces nothing.
      if (result.isNew && event.type === 'page_view') {
        await this.publishUpdate(ctx);
        this.runOnActivity(ctx);
      }
      return { ok: true };
    } catch (err) {
      if (err instanceof AppError) return failure(err.code, err.message);
      this.logger.error({ err }, 'Failed to handle tracking event');
      return failure('INTERNAL_ERROR', 'Something went wrong');
    }
  }

  /** A widget connection closed. The visit ends after the grace period unless it reconnects. */
  disconnect(ctx: VisitorContext): void {
    const state = this.presence.get(ctx.sessionId);
    if (!state) return;
    state.connections = Math.max(0, state.connections - 1);
    if (state.connections > 0) return; // another tab or connection still belongs to this visit

    state.endTimer = setTimeout(() => {
      void this.endSession(ctx);
    }, this.graceMs);
  }

  /** Cancels all pending timers. Call when the server stops. */
  dispose(): void {
    for (const state of this.presence.values()) clearTimeout(state.endTimer);
    this.presence.clear();
  }

  private async endSession(ctx: VisitorContext): Promise<void> {
    this.presence.delete(ctx.sessionId);
    try {
      const ended = await this.repo.endSession({ ...ctx, now: this.now() });
      if (ended) this.publisher.visitorLeft(ctx.workspaceId, ctx.sessionId);
    } catch (err) {
      this.logger.error({ err }, 'Failed to end visitor session');
    }
  }

  private runOnActivity(ctx: VisitorContext): void {
    this.onActivity?.(ctx).catch((err: unknown) => {
      this.logger.error({ err }, 'Activity hook failed');
    });
  }

  private async publishUpdate(ctx: VisitorContext): Promise<void> {
    const visitor = await this.repo.findSession(ctx.workspaceId, ctx.sessionId);
    if (visitor) this.publisher.visitorUpdated(ctx.workspaceId, visitor);
  }
}
