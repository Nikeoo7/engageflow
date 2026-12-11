import type { Ack } from '@engageflow/contracts';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generatePublicKey } from '../../shared/ids.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { startTestRealtime } from '../../test/realtime.js';
import { newHandshake, pageViewEvent } from '../../test/tracking-fixtures.js';
import type { EventLimit } from './event-limiter.js';

const prisma = createTestPrisma();

type TestServer = Awaited<ReturnType<typeof startTestRealtime>>;
const servers: TestServer[] = [];
const sockets: Socket[] = [];
let publicKey: string;
let workspaceId: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  publicKey = generatePublicKey();
  workspaceId = (await prisma.workspace.create({ data: { name: 'Acme', publicKey } })).id;
});

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.close();
  for (const server of servers.splice(0)) await server.close();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function start(options: { eventLimit?: EventLimit } = {}): Promise<TestServer> {
  const server = await startTestRealtime(prisma, options);
  servers.push(server);
  return server;
}

/** Opens a widget connection. Rejects with the `connect_error` if the server refuses it. */
function openWidget(server: TestServer, auth: object): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect(`${server.url}/visitor`, {
      auth,
      transports: ['websocket'],
      reconnection: false,
    });
    sockets.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

function send(socket: Socket, event: unknown): Promise<Ack> {
  return socket.timeout(2000).emitWithAck('event', event) as Promise<Ack>;
}

describe('connecting', () => {
  it('accepts a widget with a valid key and announces the visitor', async () => {
    const server = await start();

    await openWidget(server, newHandshake(publicKey));

    expect(await prisma.visitorSession.count()).toBe(1);
    expect(server.updated).toHaveLength(1);
    expect(server.updated[0]?.workspaceId).toBe(workspaceId);
  });

  it('refuses an unknown public key', async () => {
    const server = await start();

    await expect(openWidget(server, newHandshake(generatePublicKey()))).rejects.toMatchObject({
      message: 'Unknown workspace key',
      data: { code: 'UNAUTHENTICATED' },
    });
    expect(await prisma.visitorSession.count()).toBe(0);
  });

  it('refuses a handshake with missing fields', async () => {
    const server = await start();

    await expect(openWidget(server, { publicKey })).rejects.toMatchObject({
      data: { code: 'VALIDATION_ERROR' },
    });
  });

  it('treats two browsers of the same workspace as two visitors', async () => {
    const server = await start();

    await openWidget(server, newHandshake(publicKey));
    await openWidget(server, newHandshake(publicKey));

    expect(await prisma.visitor.count()).toBe(2);
    expect(await prisma.visitorSession.count()).toBe(2);
  });
});

describe('events', () => {
  it('acknowledges a page view, saves it and moves the visitor to that page', async () => {
    const server = await start();
    const socket = await openWidget(server, newHandshake(publicKey));

    const ack = await send(socket, pageViewEvent('/pricing'));

    expect(ack).toEqual({ ok: true });
    expect(await prisma.event.count()).toBe(1);
    expect((await prisma.visitorSession.findFirstOrThrow()).currentPath).toBe('/pricing');
    expect(server.updated.at(-1)?.visitor.currentPath).toBe('/pricing');
  });

  it('acknowledges a retry of the same event but stores it once', async () => {
    const server = await start();
    const socket = await openWidget(server, newHandshake(publicKey));
    const event = pageViewEvent('/pricing');

    expect(await send(socket, event)).toEqual({ ok: true });
    expect(await send(socket, event)).toEqual({ ok: true });

    expect(await prisma.event.count()).toBe(1);
  });

  it('answers an invalid event with a typed error', async () => {
    const server = await start();
    const socket = await openWidget(server, newHandshake(publicKey));

    const ack = await send(socket, { id: 'nope', type: 'page_view' });

    expect(ack).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(await prisma.event.count()).toBe(0);
  });

  it('handles events from one connection in the order they were sent', async () => {
    const server = await start();
    const socket = await openWidget(server, newHandshake(publicKey));

    await Promise.all([
      send(socket, pageViewEvent('/a')),
      send(socket, pageViewEvent('/b')),
      send(socket, pageViewEvent('/c')),
    ]);

    expect((await prisma.visitorSession.findFirstOrThrow()).currentPath).toBe('/c');
  });

  it('stops a connection that sends too many events', async () => {
    const server = await start({ eventLimit: { limit: 2, windowMs: 60_000 } });
    const socket = await openWidget(server, newHandshake(publicKey));

    expect(await send(socket, pageViewEvent('/a'))).toEqual({ ok: true });
    expect(await send(socket, pageViewEvent('/b'))).toEqual({ ok: true });
    const third = await send(socket, pageViewEvent('/c'));

    expect(third).toMatchObject({ ok: false, error: { code: 'RATE_LIMITED' } });
    expect(await prisma.event.count()).toBe(2);
  });
});

describe('leaving', () => {
  it('ends the visit shortly after the widget disconnects', async () => {
    const server = await start();
    const socket = await openWidget(server, newHandshake(publicKey));

    socket.disconnect();

    await vi.waitFor(async () => {
      const session = await prisma.visitorSession.findFirstOrThrow();
      expect(session.endedAt).not.toBeNull();
    });
    expect(server.left).toHaveLength(1);
  });
});
