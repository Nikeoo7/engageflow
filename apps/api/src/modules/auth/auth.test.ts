import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  authResponseSchema,
  meResponseSchema,
} from '@engageflow/contracts';
import { createTestApp } from '../../test/app.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';

const prisma = createTestPrisma();
const app = createTestApp(prisma);

const account = {
  name: 'Asha',
  email: 'asha@example.com',
  password: 'correct horse battery',
  workspaceName: 'Acme',
};

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

function register(body: Record<string, unknown> = account) {
  return request(app).post('/auth/register').send(body);
}

describe('POST /auth/register', () => {
  it('creates the user, workspace and OWNER membership and returns a token', async () => {
    const res = await register();

    expect(res.status).toBe(201);
    const body = authResponseSchema.parse(res.body);
    expect(body.user.email).toBe('asha@example.com');
    expect(body.memberships).toEqual([
      { workspaceId: expect.any(String), workspaceName: 'Acme', role: 'OWNER' },
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('stores a scrypt hash, never the password', async () => {
    await register();

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'asha@example.com' } });
    expect(user.passwordHash.startsWith('scrypt$')).toBe(true);
    expect(user.passwordHash).not.toContain(account.password);
  });

  it('normalises the email to lower case', async () => {
    await register({ ...account, email: '  Asha@Example.COM ' });

    expect(await prisma.user.count({ where: { email: 'asha@example.com' } })).toBe(1);
  });

  it('returns 409 for a duplicate email, whatever its case', async () => {
    await register();

    const res = await register({ ...account, email: 'ASHA@example.com' });

    expect(res.status).toBe(409);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('CONFLICT');
    expect(await prisma.workspace.count()).toBe(1);
  });

  it('returns 400 for a short password', async () => {
    const res = await register({ ...account, password: 'short' });

    expect(res.status).toBe(400);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for an invalid email', async () => {
    const res = await register({ ...account, email: 'not-an-email' });

    expect(res.status).toBe(400);
  });
});

describe('POST /auth/login and GET /auth/me', () => {
  it('logs in and lets the token read the profile', async () => {
    await register();

    const login = await request(app)
      .post('/auth/login')
      .send({ email: 'asha@example.com', password: account.password });
    expect(login.status).toBe(200);
    const { accessToken } = authResponseSchema.parse(login.body);

    const me = await request(app).get('/auth/me').set('Authorization', `Bearer ${accessToken}`);

    expect(me.status).toBe(200);
    expect(meResponseSchema.parse(me.body).memberships[0]?.role).toBe('OWNER');
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await register();

    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ email: 'asha@example.com', password: 'definitely wrong' });
    const unknownEmail = await request(app)
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'definitely wrong' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('rejects /auth/me without a token', async () => {
    const res = await request(app).get('/auth/me');

    expect(res.status).toBe(401);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects /auth/me with a garbage token', async () => {
    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer not.a.jwt');

    expect(res.status).toBe(401);
  });

  it('rejects a valid token once the user no longer exists', async () => {
    const { body } = await register();
    const { accessToken } = authResponseSchema.parse(body);
    await prisma.user.deleteMany();

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(401);
  });
});
