import request, { type Response } from 'supertest';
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

/** Pulls the `refresh_token=...` pair out of a response's Set-Cookie header. */
function refreshCookieOf(res: Response): string {
  const header = res.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : [];
  const found = cookies.find((c) => c.startsWith('refresh_token='));
  if (!found) throw new Error('No refresh_token cookie in response');
  return found.split(';')[0] as string;
}

function refresh(cookie?: string) {
  const req = request(app).post('/auth/refresh');
  return cookie ? req.set('Cookie', cookie) : req;
}

describe('refresh tokens', () => {
  it('sets an httpOnly cookie scoped to /auth and keeps the token out of the body', async () => {
    const res = await register();

    const setCookie = (res.headers['set-cookie'] as unknown as string[]).join('\n');
    expect(setCookie).toMatch(/refresh_token=/);
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/Path=\/auth/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    expect(JSON.stringify(res.body)).not.toContain(refreshCookieOf(res).split('=')[1]);
  });

  it('stores only a hash of the refresh token', async () => {
    const res = await register();
    const raw = refreshCookieOf(res).split('=')[1] as string;

    const rows = await prisma.refreshToken.findMany();

    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).not.toBe(raw);
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('uses SameSite=None and Secure when secure cookies are on', async () => {
    const secureApp = createTestApp(prisma, { secureCookies: true });

    const res = await request(secureApp).post('/auth/register').send(account);

    const setCookie = (res.headers['set-cookie'] as unknown as string[]).join('\n');
    expect(setCookie).toMatch(/SameSite=None/);
    expect(setCookie).toMatch(/Secure/);
  });

  it('exchanges a refresh token for a new access token and a rotated cookie', async () => {
    const first = refreshCookieOf(await register());

    const res = await refresh(first);

    expect(res.status).toBe(200);
    const { accessToken } = authResponseSchema.parse(res.body);
    expect(refreshCookieOf(res)).not.toBe(first);
    const me = await request(app).get('/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
  });

  it('revokes the whole family when an old token is replayed', async () => {
    const first = refreshCookieOf(await register());
    const second = refreshCookieOf(await refresh(first));

    const replay = await refresh(first);
    const afterReplay = await refresh(second);

    expect(replay.status).toBe(401);
    expect(afterReplay.status).toBe(401);
  });

  it('keeps separate logins independent', async () => {
    await register();
    const loginA = await request(app)
      .post('/auth/login')
      .send({ email: account.email, password: account.password });
    const loginB = await request(app)
      .post('/auth/login')
      .send({ email: account.email, password: account.password });
    const cookieA = refreshCookieOf(loginA);
    const cookieB = refreshCookieOf(loginB);

    await refresh(cookieA);
    const replayA = await refresh(cookieA);
    const stillB = await refresh(cookieB);

    expect(replayA.status).toBe(401);
    expect(stillB.status).toBe(200);
  });

  it('returns 401 without a cookie', async () => {
    const res = await refresh();

    expect(res.status).toBe(401);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 401 for an unknown token', async () => {
    const res = await refresh('refresh_token=not-a-real-token');

    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    const cookie = refreshCookieOf(await register());
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await refresh(cookie);

    expect(res.status).toBe(401);
  });

  it('removes the cookie when a refresh is rejected', async () => {
    const res = await refresh('refresh_token=not-a-real-token');

    const setCookie = (res.headers['set-cookie'] as unknown as string[]).join('\n');
    expect(setCookie).toMatch(/refresh_token=;/);
  });
});

describe('POST /auth/logout', () => {
  it('revokes the login and clears the cookie', async () => {
    const cookie = refreshCookieOf(await register());

    const res = await request(app).post('/auth/logout').set('Cookie', cookie);

    expect(res.status).toBe(204);
    expect((res.headers['set-cookie'] as unknown as string[]).join('\n')).toMatch(
      /refresh_token=;/,
    );
    expect((await refresh(cookie)).status).toBe(401);
  });

  it('also invalidates the newest token of that login', async () => {
    const first = refreshCookieOf(await register());
    const second = refreshCookieOf(await refresh(first));

    await request(app).post('/auth/logout').set('Cookie', second);

    expect((await refresh(second)).status).toBe(401);
  });

  it('succeeds even when nobody is logged in', async () => {
    const res = await request(app).post('/auth/logout');

    expect(res.status).toBe(204);
  });
});
