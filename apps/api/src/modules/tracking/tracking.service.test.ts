import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../../logger.js';
import { generatePublicKey } from '../../shared/ids.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { createRecordingPublisher } from '../../test/realtime.js';
import {
  clickEvent,
  heartbeatEvent,
  newHandshake,
  pageViewEvent,
} from '../../test/tracking-fixtures.js';
import { TrackingRepository } from './tracking.repository.js';
import { TrackingService } from './tracking.service.js';

const prisma = createTestPrisma();
const repo = new TrackingRepository(prisma);
const GRACE_MS = 50;

let publicKey: string;
let workspaceId: string;
let recorder: ReturnType<typeof createRecordingPublisher>;
let service: TrackingService;

beforeEach(async () => {
  await resetDatabase(prisma);
  publicKey = generatePublicKey();
  workspaceId = (await prisma.workspace.create({ data: { name: 'Acme', publicKey } })).id;
  recorder = createRecordingPublisher();
  service = new TrackingService(repo, recorder.publisher, {
    logger: createLogger('silent'),
    disconnectGraceMs: GRACE_MS,
  });
});

afterEach(() => {
  service.dispose();
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('connect', () => {
  it('rejects a public key that belongs to no workspace', async () => {
    await expect(
      service.connect(newHandshake(generatePublicKey()), undefined),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('starts a visit and announces the visitor', async () => {
    const ctx = await service.connect(newHandshake(publicKey), 'TestBrowser/1.0');

    expect(ctx.workspaceId).toBe(workspaceId);
    expect(recorder.updated).toHaveLength(1);
    expect(recorder.updated[0]?.workspaceId).toBe(workspaceId);
    expect(recorder.updated[0]?.visitor).toMatchObject({
      sessionId: ctx.sessionId,
      userAgent: 'TestBrowser/1.0',
    });
  });
});

describe('handleEvent', () => {
  it('saves a page view once and announces it only the first time', async () => {
    const ctx = await service.connect(newHandshake(publicKey), undefined);
    const event = pageViewEvent('/pricing');

    expect(await service.handleEvent(ctx, event)).toEqual({ ok: true });
    expect(await service.handleEvent(ctx, event)).toEqual({ ok: true }); // a retry

    expect(await prisma.event.count()).toBe(1);
    // one announcement for connecting, one for the page view, none for the retry
    expect(recorder.updated).toHaveLength(2);
    expect(recorder.updated[1]?.visitor.currentPath).toBe('/pricing');
  });

  it('saves a click with its details', async () => {
    const ctx = await service.connect(newHandshake(publicKey), undefined);

    await service.handleEvent(ctx, clickEvent('/pricing', 'button', 'Book a demo'));

    const saved = await prisma.event.findFirstOrThrow();
    expect(saved.type).toBe('CLICK');
    expect(saved.data).toEqual({ tag: 'button', label: 'Book a demo' });
  });

  it('announces a heartbeat only when the idle state changes', async () => {
    const ctx = await service.connect(newHandshake(publicKey), undefined);

    await service.handleEvent(ctx, heartbeatEvent(false));
    expect(recorder.updated).toHaveLength(1);

    await service.handleEvent(ctx, heartbeatEvent(true));
    expect(recorder.updated).toHaveLength(2);
    expect(recorder.updated[1]?.visitor.idle).toBe(true);

    await service.handleEvent(ctx, heartbeatEvent(true));
    expect(recorder.updated).toHaveLength(2);
  });

  it('answers a malformed event with an error and saves nothing', async () => {
    const ctx = await service.connect(newHandshake(publicKey), undefined);

    const ack = await service.handleEvent(ctx, { type: 'keystroke', payload: { key: 'a' } });

    expect(ack).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(await prisma.event.count()).toBe(0);
  });
});

describe('disconnect', () => {
  it('ends the visit after the grace period and announces that the visitor left', async () => {
    const ctx = await service.connect(newHandshake(publicKey), undefined);

    service.disconnect(ctx);

    await vi.waitFor(() => expect(recorder.left).toHaveLength(1));
    expect(recorder.left[0]).toEqual({ workspaceId, sessionId: ctx.sessionId });
    const session = await prisma.visitorSession.findUniqueOrThrow({ where: { id: ctx.sessionId } });
    expect(session.endedAt).not.toBeNull();
  });

  it('keeps the visit if the visitor reconnects within the grace period', async () => {
    const handshake = newHandshake(publicKey);
    const first = await service.connect(handshake, undefined);

    service.disconnect(first); // for example a page navigation
    const second = await service.connect(handshake, undefined);
    await pause(GRACE_MS * 3);

    expect(second.sessionId).toBe(first.sessionId);
    expect(recorder.left).toHaveLength(0);
    const session = await prisma.visitorSession.findUniqueOrThrow({
      where: { id: first.sessionId },
    });
    expect(session.endedAt).toBeNull();
  });

  it('waits for every connection of a visit to close', async () => {
    const handshake = newHandshake(publicKey);
    const a = await service.connect(handshake, undefined);
    const b = await service.connect(handshake, undefined);

    service.disconnect(a);
    await pause(GRACE_MS * 3);
    expect(recorder.left).toHaveLength(0);

    service.disconnect(b);
    await vi.waitFor(() => expect(recorder.left).toHaveLength(1));
  });
});

describe('onActivity hook', () => {
  function hookedService(onActivity: (ctx: { sessionId: string }) => Promise<unknown>) {
    return new TrackingService(repo, recorder.publisher, {
      logger: createLogger('silent'),
      disconnectGraceMs: GRACE_MS,
      onActivity,
    });
  }

  it('runs after a new page view and after a heartbeat, but not after a repeated page view', async () => {
    const calls: string[] = [];
    const hooked = hookedService(async (ctx) => {
      calls.push(ctx.sessionId);
    });
    const ctx = await hooked.connect(newHandshake(publicKey), undefined);
    const view = pageViewEvent('/pricing');

    await hooked.handleEvent(ctx, view);
    await hooked.handleEvent(ctx, view); // a retry
    await hooked.handleEvent(ctx, heartbeatEvent(false));

    expect(calls).toEqual([ctx.sessionId, ctx.sessionId]);
    hooked.dispose();
  });

  it('does not run after a click', async () => {
    const calls: string[] = [];
    const hooked = hookedService(async (ctx) => {
      calls.push(ctx.sessionId);
    });
    const ctx = await hooked.connect(newHandshake(publicKey), undefined);

    await hooked.handleEvent(ctx, clickEvent('/pricing', 'button'));

    expect(calls).toEqual([]);
    hooked.dispose();
  });

  it('still acknowledges the event when the hook fails', async () => {
    const hooked = hookedService(() => Promise.reject(new Error('engine down')));
    const ctx = await hooked.connect(newHandshake(publicKey), undefined);

    expect(await hooked.handleEvent(ctx, pageViewEvent('/pricing'))).toEqual({ ok: true });
    expect(await hooked.handleEvent(ctx, heartbeatEvent(false))).toEqual({ ok: true });
    hooked.dispose();
  });
});
