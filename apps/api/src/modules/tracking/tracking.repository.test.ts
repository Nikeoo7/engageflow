import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { generatePublicKey } from '../../shared/ids.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { TrackingRepository } from './tracking.repository.js';

const prisma = createTestPrisma();
const repo = new TrackingRepository(prisma);

const ANON = '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b';
const OTHER_ANON = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CLIENT_SESSION = '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f';
const EVENT_ID = '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e';
const T0 = new Date('2026-12-11T10:00:00.000Z');
const T1 = new Date('2026-12-11T10:00:20.000Z');

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createWorkspace(name = 'Acme') {
  const publicKey = generatePublicKey();
  const workspace = await prisma.workspace.create({ data: { name, publicKey } });
  return { id: workspace.id, publicKey };
}

async function startSession(
  workspaceId: string,
  overrides: Partial<{ anonymousId: string; clientSessionId: string; now: Date }> = {},
) {
  return repo.startOrResumeSession({
    workspaceId,
    anonymousId: overrides.anonymousId ?? ANON,
    clientSessionId: overrides.clientSessionId ?? CLIENT_SESSION,
    userAgent: 'TestBrowser/1.0',
    referrer: null,
    now: overrides.now ?? T0,
  });
}

describe('findWorkspaceIdByPublicKey', () => {
  it('finds the workspace that owns the key and returns null for an unknown key', async () => {
    const workspace = await createWorkspace();

    expect(await repo.findWorkspaceIdByPublicKey(workspace.publicKey)).toBe(workspace.id);
    expect(await repo.findWorkspaceIdByPublicKey(generatePublicKey())).toBeNull();
  });
});

describe('startOrResumeSession', () => {
  it('creates a visitor and a session', async () => {
    const workspace = await createWorkspace();

    const { visitorId, sessionId } = await startSession(workspace.id);

    expect(visitorId).toBeTruthy();
    expect(sessionId).toBeTruthy();
    expect(await prisma.visitor.count()).toBe(1);
    expect(await prisma.visitorSession.count()).toBe(1);
  });

  it('resumes the same session instead of creating another, and reopens an ended one', async () => {
    const workspace = await createWorkspace();
    const first = await startSession(workspace.id);
    await repo.endSession({ workspaceId: workspace.id, sessionId: first.sessionId, now: T0 });

    const second = await startSession(workspace.id, { now: T1 });

    expect(second).toEqual(first);
    expect(await prisma.visitorSession.count()).toBe(1);
    const row = await prisma.visitorSession.findUniqueOrThrow({ where: { id: first.sessionId } });
    expect(row.endedAt).toBeNull();
    expect(row.lastSeenAt).toEqual(T1);
  });

  it('gives a returning visitor a new session in the same visitor row', async () => {
    const workspace = await createWorkspace();

    await startSession(workspace.id);
    await startSession(workspace.id, { clientSessionId: OTHER_ANON });

    expect(await prisma.visitor.count()).toBe(1);
    expect(await prisma.visitorSession.count()).toBe(2);
  });

  it('refuses to resume a session id that belongs to another visitor', async () => {
    const workspace = await createWorkspace();
    await startSession(workspace.id);

    await expect(startSession(workspace.id, { anonymousId: OTHER_ANON })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });

  it('keeps workspaces apart even when the browser ids are identical', async () => {
    const a = await createWorkspace('A');
    const b = await createWorkspace('B');

    const sessionA = await startSession(a.id);
    const sessionB = await startSession(b.id);

    expect(sessionA.sessionId).not.toBe(sessionB.sessionId);
    expect(await prisma.visitor.count()).toBe(2);
    expect(await prisma.visitorSession.count()).toBe(2);
  });
});

describe('recordEvent', () => {
  it('saves a page view and moves the session to that page', async () => {
    const workspace = await createWorkspace();
    const { sessionId } = await startSession(workspace.id);

    const result = await repo.recordEvent({
      workspaceId: workspace.id,
      sessionId,
      clientEventId: EVENT_ID,
      type: 'PAGE_VIEW',
      path: '/pricing',
      sentAt: T1,
      now: T1,
    });

    expect(result).toEqual({ isNew: true });
    const session = await prisma.visitorSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(session.currentPath).toBe('/pricing');
    expect(session.currentPathSince).toEqual(T1);
  });

  it('stores click details', async () => {
    const workspace = await createWorkspace();
    const { sessionId } = await startSession(workspace.id);

    await repo.recordEvent({
      workspaceId: workspace.id,
      sessionId,
      clientEventId: EVENT_ID,
      type: 'CLICK',
      path: '/pricing',
      data: { tag: 'button', label: 'Book a demo' },
      sentAt: T1,
      now: T1,
    });

    const event = await prisma.event.findFirstOrThrow();
    expect(event.type).toBe('CLICK');
    expect(event.data).toEqual({ tag: 'button', label: 'Book a demo' });
  });

  it('ignores a retry of the same event without changing anything', async () => {
    const workspace = await createWorkspace();
    const { sessionId } = await startSession(workspace.id);
    const event = {
      workspaceId: workspace.id,
      sessionId,
      clientEventId: EVENT_ID,
      type: 'PAGE_VIEW' as const,
      path: '/pricing',
      sentAt: T1,
    };
    await repo.recordEvent({ ...event, now: T1 });
    await repo.recordEvent({
      ...event,
      clientEventId: '6c7d8e9f-0a1b-4c2d-8e3f-4a5b6c7d8e9f',
      path: '/contact',
      now: T1,
    });

    // The first event arrives again late (a retry): it must not move the visitor back.
    const retry = await repo.recordEvent({ ...event, now: new Date('2026-12-11T10:05:00.000Z') });

    expect(retry).toEqual({ isNew: false });
    expect(await prisma.event.count()).toBe(2);
    const session = await prisma.visitorSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(session.currentPath).toBe('/contact');
  });

  it('does not attach an event to a session of another workspace', async () => {
    const a = await createWorkspace('A');
    const b = await createWorkspace('B');
    const { sessionId } = await startSession(a.id);

    await expect(
      repo.recordEvent({
        workspaceId: b.id,
        sessionId,
        clientEventId: EVENT_ID,
        type: 'PAGE_VIEW',
        path: '/',
        sentAt: T1,
        now: T1,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await prisma.event.count()).toBe(0);
  });
});

describe('touchSession and endSession', () => {
  it('records a heartbeat with the idle flag', async () => {
    const workspace = await createWorkspace();
    const { sessionId } = await startSession(workspace.id);

    const touched = await repo.touchSession({
      workspaceId: workspace.id,
      sessionId,
      idle: true,
      now: T1,
    });

    expect(touched).toBe(true);
    const row = await prisma.visitorSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(row.isIdle).toBe(true);
    expect(row.lastSeenAt).toEqual(T1);
  });

  it('ignores heartbeats from another workspace and for ended sessions', async () => {
    const a = await createWorkspace('A');
    const b = await createWorkspace('B');
    const { sessionId } = await startSession(a.id);

    expect(await repo.touchSession({ workspaceId: b.id, sessionId, idle: false, now: T1 })).toBe(
      false,
    );
    await repo.endSession({ workspaceId: a.id, sessionId, now: T1 });
    expect(await repo.touchSession({ workspaceId: a.id, sessionId, idle: false, now: T1 })).toBe(
      false,
    );
  });

  it('ends a session only once', async () => {
    const workspace = await createWorkspace();
    const { sessionId } = await startSession(workspace.id);

    expect(await repo.endSession({ workspaceId: workspace.id, sessionId, now: T1 })).toBe(true);
    expect(await repo.endSession({ workspaceId: workspace.id, sessionId, now: T1 })).toBe(false);
  });
});

describe('listLiveSessions', () => {
  it('lists recent, un-ended sessions of that workspace only, newest activity first', async () => {
    const a = await createWorkspace('A');
    const b = await createWorkspace('B');
    const older = await startSession(a.id, { now: new Date('2026-12-11T10:00:10.000Z') });
    await startSession(a.id, { clientSessionId: OTHER_ANON, now: T1 });
    await startSession(b.id);

    const live = await repo.listLiveSessions({ workspaceId: a.id, activeSince: T0 });

    expect(live).toHaveLength(2);
    expect(live[0]?.lastSeenAt).toBe(T1.toISOString());
    expect(live[1]?.sessionId).toBe(older.sessionId);
  });

  it('leaves out ended sessions and sessions not seen recently', async () => {
    const workspace = await createWorkspace();
    const ended = await startSession(workspace.id, { now: T1 });
    await repo.endSession({ workspaceId: workspace.id, sessionId: ended.sessionId, now: T1 });
    await startSession(workspace.id, { clientSessionId: OTHER_ANON, now: T0 });

    const live = await repo.listLiveSessions({
      workspaceId: workspace.id,
      activeSince: new Date('2026-12-11T10:00:05.000Z'),
    });

    expect(live).toEqual([]);
  });

  it('describes a session in the shape the dashboard expects', async () => {
    const workspace = await createWorkspace();
    const other = await createWorkspace('Other');
    const { sessionId } = await startSession(workspace.id);
    await repo.recordEvent({
      workspaceId: workspace.id,
      sessionId,
      clientEventId: EVENT_ID,
      type: 'PAGE_VIEW',
      path: '/pricing',
      sentAt: T1,
      now: T1,
    });

    const visitor = await repo.findSession(workspace.id, sessionId);

    expect(visitor).toMatchObject({
      sessionId,
      currentPath: '/pricing',
      currentPathSince: T1.toISOString(),
      idle: false,
      userAgent: 'TestBrowser/1.0',
    });
    expect(await repo.findSession(other.id, sessionId)).toBeNull();
  });
});
