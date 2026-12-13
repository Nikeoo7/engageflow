import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  authResponseSchema,
  membersResponseSchema,
  workspaceResponseSchema,
  type Role,
} from '@engageflow/contracts';
import { createTestApp } from '../../test/app.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';

const prisma = createTestPrisma();
const app = createTestApp(prisma);

const PASSWORD = 'correct horse battery';
const MISSING_ID = '019b0000-0000-7000-8000-000000000000';

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** Registers a user who owns a brand-new workspace. */
async function signUp(name: string) {
  const res = await request(app)
    .post('/auth/register')
    .send({
      name,
      email: `${name.toLowerCase()}@example.com`,
      password: PASSWORD,
      workspaceName: `${name} Inc`,
    });
  const body = authResponseSchema.parse(res.body);
  return {
    token: body.accessToken,
    userId: body.user.id,
    workspaceId: body.memberships[0]?.workspaceId as string,
  };
}

/** Invitations are not built yet, so tests add members straight into the database. */
async function addMember(name: string, workspaceId: string, role: Role) {
  const user = await signUp(name);
  await prisma.membership.create({ data: { userId: user.userId, workspaceId, role } });
  return user;
}

function get(path: string, token?: string) {
  const req = request(app).get(path);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
}

describe('GET /workspaces/:workspaceId', () => {
  it('returns the workspace and the caller role to a member', async () => {
    const owner = await signUp('Asha');

    const res = await get(`/workspaces/${owner.workspaceId}`, owner.token);

    expect(res.status).toBe(200);
    const body = workspaceResponseSchema.parse(res.body);
    expect(body).toMatchObject({ id: owner.workspaceId, name: 'Asha Inc', role: 'OWNER' });
    const stored = await prisma.workspace.findUniqueOrThrow({ where: { id: owner.workspaceId } });
    expect(body.publicKey).toBe(stored.publicKey);
  });

  it('requires a login', async () => {
    const owner = await signUp('Asha');

    const res = await get(`/workspaces/${owner.workspaceId}`);

    expect(res.status).toBe(401);
  });

  it('gives a non-member the same 404 as a workspace that does not exist', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');

    const foreign = await get(`/workspaces/${asha.workspaceId}`, ben.token);
    const missing = await get(`/workspaces/${MISSING_ID}`, ben.token);

    expect(foreign.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
    expect(apiErrorResponseSchema.parse(foreign.body).error.code).toBe('NOT_FOUND');
  });

  it('returns 404 for an id that is not a UUID', async () => {
    const owner = await signUp('Asha');

    const res = await get('/workspaces/not-a-uuid', owner.token);

    expect(res.status).toBe(404);
  });
});

describe('GET /workspaces/:workspaceId/members', () => {
  it('lets an OWNER and an ADMIN list the members', async () => {
    const owner = await signUp('Asha');
    const admin = await addMember('Dev', owner.workspaceId, 'ADMIN');

    const asOwner = await get(`/workspaces/${owner.workspaceId}/members`, owner.token);
    const asAdmin = await get(`/workspaces/${owner.workspaceId}/members`, admin.token);

    expect(asOwner.status).toBe(200);
    expect(asAdmin.status).toBe(200);
    const { members } = membersResponseSchema.parse(asOwner.body);
    expect(members.map((m) => m.role)).toEqual(['OWNER', 'ADMIN']);
  });

  it('forbids an AGENT', async () => {
    const owner = await signUp('Asha');
    const agent = await addMember('Eli', owner.workspaceId, 'AGENT');

    const res = await get(`/workspaces/${owner.workspaceId}/members`, agent.token);

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('FORBIDDEN');
  });

  it('never includes password data', async () => {
    const owner = await signUp('Asha');

    const res = await get(`/workspaces/${owner.workspaceId}/members`, owner.token);

    expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);
  });

  it('only lists members of that workspace (tenant isolation)', async () => {
    const asha = await signUp('Asha');
    await signUp('Ben');

    const res = await get(`/workspaces/${asha.workspaceId}/members`, asha.token);

    const { members } = membersResponseSchema.parse(res.body);
    expect(members.map((m) => m.email)).toEqual(['asha@example.com']);
  });

  it('applies a role change on the next request, even with the same token', async () => {
    const owner = await signUp('Asha');
    const agent = await addMember('Eli', owner.workspaceId, 'AGENT');
    const path = `/workspaces/${owner.workspaceId}/members`;

    expect((await get(path, agent.token)).status).toBe(403);
    await prisma.membership.update({
      where: { userId_workspaceId: { userId: agent.userId, workspaceId: owner.workspaceId } },
      data: { role: 'ADMIN' },
    });

    expect((await get(path, agent.token)).status).toBe(200);
  });

  it('stops a removed member immediately', async () => {
    const owner = await signUp('Asha');
    const admin = await addMember('Dev', owner.workspaceId, 'ADMIN');
    await prisma.membership.deleteMany({
      where: { userId: admin.userId, workspaceId: owner.workspaceId },
    });

    const res = await get(`/workspaces/${owner.workspaceId}/members`, admin.token);

    expect(res.status).toBe(404);
  });
});
