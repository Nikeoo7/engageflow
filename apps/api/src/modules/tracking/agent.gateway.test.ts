import { authResponseSchema } from '@engageflow/contracts';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../test/app.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { startTestRealtime } from '../../test/realtime.js';
import { newHandshake, pageViewEvent } from '../../test/tracking-fixtures.js';

const prisma = createTestPrisma();
const app = createTestApp(prisma);

type TestServer = Awaited<ReturnType<typeof startTestRealtime>>;
let server: TestServer;
const sockets: Socket[] = [];

beforeEach(async () => {
  await resetDatabase(prisma);
  server = await startTestRealtime(prisma, { broadcast: true });
});

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.close();
  await server.close();
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** Registers a user with a new workspace and returns what a dashboard and a widget need. */
async function signUp(name: string) {
  const res = await request(app)
    .post('/auth/register')
    .send({
      name,
      email: `${name.toLowerCase()}@example.com`,
      password: 'correct horse battery',
      workspaceName: `${name} Inc`,
    });
  const body = authResponseSchema.parse(res.body);
  const workspaceId = body.memberships[0]?.workspaceId as string;
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  return { token: body.accessToken, workspaceId, publicKey: workspace.publicKey };
}

function open(namespace: string, auth: object): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect(`${server.url}${namespace}`, {
      auth,
      transports: ['websocket'],
      reconnection: false,
    });
    sockets.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

const openDashboard = (auth: object) => open('/agent', auth);
const openWidget = (auth: object) => open('/visitor', auth);

/** Starts writing down every `name` event the socket receives. */
function collect(
  socket: Socket,
  name: string,
): { type: string; payload: Record<string, unknown> }[] {
  const received: { type: string; payload: Record<string, unknown> }[] = [];
  socket.on(name, (message) => received.push(message));
  return received;
}

describe('dashboard connecting', () => {
  it('accepts a member with a valid token', async () => {
    const asha = await signUp('Asha');

    await expect(
      openDashboard({ accessToken: asha.token, workspaceId: asha.workspaceId }),
    ).resolves.toBeDefined();
  });

  it('refuses a bad token', async () => {
    const asha = await signUp('Asha');

    await expect(
      openDashboard({ accessToken: 'not-a-token', workspaceId: asha.workspaceId }),
    ).rejects.toMatchObject({ data: { code: 'UNAUTHENTICATED' } });
  });

  it('refuses a user who is not a member, as if the workspace did not exist', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');

    await expect(
      openDashboard({ accessToken: ben.token, workspaceId: asha.workspaceId }),
    ).rejects.toMatchObject({ message: 'Workspace not found', data: { code: 'NOT_FOUND' } });
  });

  it('refuses a handshake with missing fields', async () => {
    const asha = await signUp('Asha');

    await expect(openDashboard({ accessToken: asha.token })).rejects.toMatchObject({
      data: { code: 'VALIDATION_ERROR' },
    });
  });
});

describe('live updates', () => {
  it('tells the dashboard when a visitor arrives and moves to a page', async () => {
    const asha = await signUp('Asha');
    const dashboard = await openDashboard({
      accessToken: asha.token,
      workspaceId: asha.workspaceId,
    });
    const updates = collect(dashboard, 'visitor.updated');

    const widget = await openWidget(newHandshake(asha.publicKey));
    await widget.timeout(2000).emitWithAck('event', pageViewEvent('/pricing'));

    await vi.waitFor(() => expect(updates.length).toBeGreaterThanOrEqual(2));
    expect(updates[0]?.type).toBe('visitor.updated');
    expect(updates.at(-1)?.payload).toMatchObject({ currentPath: '/pricing' });
  });

  it('tells the dashboard when a visitor leaves', async () => {
    const asha = await signUp('Asha');
    const dashboard = await openDashboard({
      accessToken: asha.token,
      workspaceId: asha.workspaceId,
    });
    const left = collect(dashboard, 'visitor.left');
    const widget = await openWidget(newHandshake(asha.publicKey));

    widget.disconnect();

    await vi.waitFor(() => expect(left).toHaveLength(1));
    expect(left[0]?.payload).toHaveProperty('sessionId');
  });

  it('keeps one workspace out of another workspace dashboard', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');
    const benDashboard = await openDashboard({
      accessToken: ben.token,
      workspaceId: ben.workspaceId,
    });
    const benUpdates = collect(benDashboard, 'visitor.updated');
    const ashaDashboard = await openDashboard({
      accessToken: asha.token,
      workspaceId: asha.workspaceId,
    });
    const ashaUpdates = collect(ashaDashboard, 'visitor.updated');

    const widget = await openWidget(newHandshake(asha.publicKey));
    await widget.timeout(2000).emitWithAck('event', pageViewEvent('/pricing'));

    await vi.waitFor(() => expect(ashaUpdates.length).toBeGreaterThan(0));
    expect(benUpdates).toHaveLength(0);
  });
});
