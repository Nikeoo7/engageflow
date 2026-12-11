import { authResponseSchema, liveVisitorsResponseSchema } from '@engageflow/contracts';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/app.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { TrackingRepository } from './tracking.repository.js';

const prisma = createTestPrisma();
const app = createTestApp(prisma);
const repo = new TrackingRepository(prisma);

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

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
  return { token: body.accessToken, workspaceId: body.memberships[0]?.workspaceId as string };
}

/** Starts a visit seen `agoMs` milliseconds ago. */
function startVisit(workspaceId: string, agoMs: number) {
  return repo.startOrResumeSession({
    workspaceId,
    anonymousId: crypto.randomUUID(),
    clientSessionId: crypto.randomUUID(),
    userAgent: 'TestBrowser/1.0',
    referrer: null,
    now: new Date(Date.now() - agoMs),
  });
}

function getLive(workspaceId: string, token?: string) {
  const req = request(app).get(`/workspaces/${workspaceId}/visitors/live`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
}

describe('GET /workspaces/:workspaceId/visitors/live', () => {
  it('lists recent visits and leaves out old, ended and other-workspace ones', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');
    const live = await startVisit(asha.workspaceId, 1_000);
    await startVisit(asha.workspaceId, 5 * 60_000); // not seen for 5 minutes
    const ended = await startVisit(asha.workspaceId, 1_000);
    await prisma.visitorSession.update({
      where: { id: ended.sessionId },
      data: { endedAt: new Date() },
    });
    await startVisit(ben.workspaceId, 1_000);

    const res = await getLive(asha.workspaceId, asha.token);

    expect(res.status).toBe(200);
    const body = liveVisitorsResponseSchema.parse(res.body);
    expect(body.visitors.map((v) => v.sessionId)).toEqual([live.sessionId]);
  });

  it('returns an empty list when nobody is on the site', async () => {
    const asha = await signUp('Asha');

    const res = await getLive(asha.workspaceId, asha.token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ visitors: [] });
  });

  it('requires a login', async () => {
    const asha = await signUp('Asha');

    expect((await getLive(asha.workspaceId)).status).toBe(401);
  });

  it('answers 404 to someone who is not a member', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');

    expect((await getLive(asha.workspaceId, ben.token)).status).toBe(404);
  });
});
