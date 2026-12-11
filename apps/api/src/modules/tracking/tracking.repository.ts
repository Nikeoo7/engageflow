import type { LiveVisitor } from '@engageflow/contracts';
import type { PrismaClient } from '../../db/prisma.js';
import { AppError } from '../../shared/errors.js';

/** Matches the `EventType` enum in the database. */
export type TrackedEventType = 'PAGE_VIEW' | 'CLICK';

interface SessionRow {
  id: string;
  visitorId: string;
  currentPath: string | null;
  currentPathSince: Date | null;
  isIdle: boolean;
  startedAt: Date;
  lastSeenAt: Date;
  userAgent: string | null;
  referrer: string | null;
}

function toLiveVisitor(row: SessionRow): LiveVisitor {
  return {
    sessionId: row.id,
    visitorId: row.visitorId,
    currentPath: row.currentPath,
    currentPathSince: row.currentPathSince?.toISOString() ?? null,
    idle: row.isIdle,
    startedAt: row.startedAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    userAgent: row.userAgent,
    referrer: row.referrer,
  };
}

/**
 * The only place that touches the tracking tables. Every method takes a `workspaceId` and
 * uses it in the query, so one workspace can never read or change another's data.
 * Callers pass `now` so tests (and the service) control the clock.
 */
export class TrackingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Which workspace does this public key belong to? `null` if no workspace has it. */
  async findWorkspaceIdByPublicKey(publicKey: string): Promise<string | null> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { publicKey },
      select: { id: true },
    });
    return workspace?.id ?? null;
  }

  /**
   * Called when a widget connects. Creates the visitor and the session if they are new, or
   * resumes them (for example after a reconnect), and returns the server's ids.
   */
  async startOrResumeSession(input: {
    workspaceId: string;
    anonymousId: string;
    clientSessionId: string;
    userAgent: string | null;
    referrer: string | null;
    now: Date;
  }): Promise<{ visitorId: string; sessionId: string }> {
    const { workspaceId, anonymousId, clientSessionId, now } = input;

    const visitor = await this.prisma.visitor.upsert({
      where: { workspaceId_anonymousId: { workspaceId, anonymousId } },
      create: { workspaceId, anonymousId, firstSeenAt: now, lastSeenAt: now },
      update: { lastSeenAt: now },
      select: { id: true },
    });

    // A session id belongs to one visitor. Someone replaying another visitor's session id
    // must not be able to resume (or reopen) that session.
    const existing = await this.prisma.visitorSession.findUnique({
      where: { workspaceId_clientSessionId: { workspaceId, clientSessionId } },
      select: { visitorId: true },
    });
    if (existing && existing.visitorId !== visitor.id) {
      throw new AppError('CONFLICT', 'Session belongs to another visitor');
    }

    const session = await this.prisma.visitorSession.upsert({
      where: { workspaceId_clientSessionId: { workspaceId, clientSessionId } },
      create: {
        workspaceId,
        visitorId: visitor.id,
        clientSessionId,
        startedAt: now,
        lastSeenAt: now,
        userAgent: input.userAgent,
        referrer: input.referrer,
      },
      update: { lastSeenAt: now, endedAt: null },
      select: { id: true },
    });

    return { visitorId: visitor.id, sessionId: session.id };
  }

  /**
   * Saves an event once. A repeat of the same `clientEventId` (a retry) is skipped by the
   * database and reported as `isNew: false`. A new page view also moves the session to that page.
   */
  recordEvent(input: {
    workspaceId: string;
    sessionId: string;
    clientEventId: string;
    type: TrackedEventType;
    path: string;
    data?: Record<string, string>;
    sentAt: Date;
    now: Date;
  }): Promise<{ isNew: boolean }> {
    const { workspaceId, sessionId, now } = input;

    return this.prisma.$transaction(async (tx) => {
      // The session must belong to this workspace, so an event can never be attached to another tenant's visit.
      const session = await tx.visitorSession.findFirst({
        where: { id: sessionId, workspaceId },
        select: { id: true },
      });
      if (!session) throw new AppError('NOT_FOUND', 'Session not found');

      // createMany + skipDuplicates is "INSERT ... ON CONFLICT DO NOTHING": a duplicate is not an error.
      const { count } = await tx.event.createMany({
        data: [
          {
            workspaceId,
            sessionId,
            clientEventId: input.clientEventId,
            type: input.type,
            path: input.path,
            data: input.data,
            sentAt: input.sentAt,
          },
        ],
        skipDuplicates: true,
      });
      if (count === 0) return { isNew: false };

      await tx.visitorSession.update({
        where: { id: sessionId },
        data:
          input.type === 'PAGE_VIEW'
            ? { currentPath: input.path, currentPathSince: now, lastSeenAt: now }
            : { lastSeenAt: now },
      });
      return { isNew: true };
    });
  }

  /** A heartbeat: the visitor is still here, and either active or idle. False if the session is unknown or ended. */
  async touchSession(input: {
    workspaceId: string;
    sessionId: string;
    idle: boolean;
    now: Date;
  }): Promise<boolean> {
    const { count } = await this.prisma.visitorSession.updateMany({
      where: { id: input.sessionId, workspaceId: input.workspaceId, endedAt: null },
      data: { lastSeenAt: input.now, isIdle: input.idle },
    });
    return count === 1;
  }

  /** Marks a visit as over. False if it was unknown or already ended. */
  async endSession(input: { workspaceId: string; sessionId: string; now: Date }): Promise<boolean> {
    const { count } = await this.prisma.visitorSession.updateMany({
      where: { id: input.sessionId, workspaceId: input.workspaceId, endedAt: null },
      data: { endedAt: input.now },
    });
    return count === 1;
  }

  /** One session as the dashboard shows it, whether or not it is still live. */
  async findSession(workspaceId: string, sessionId: string): Promise<LiveVisitor | null> {
    const row = await this.prisma.visitorSession.findFirst({
      where: { id: sessionId, workspaceId },
    });
    return row ? toLiveVisitor(row) : null;
  }

  /** Sessions that have not ended and were seen since `activeSince`, newest activity first. */
  async listLiveSessions(input: {
    workspaceId: string;
    activeSince: Date;
    limit?: number;
  }): Promise<LiveVisitor[]> {
    const rows = await this.prisma.visitorSession.findMany({
      where: {
        workspaceId: input.workspaceId,
        endedAt: null,
        lastSeenAt: { gte: input.activeSince },
      },
      orderBy: { lastSeenAt: 'desc' },
      take: input.limit ?? 200,
    });
    return rows.map(toLiveVisitor);
  }
}
