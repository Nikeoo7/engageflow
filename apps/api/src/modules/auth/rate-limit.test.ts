import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema } from '@engageflow/contracts';
import { createTestApp } from '../../test/app.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';

const prisma = createTestPrisma();
const WINDOW = { windowMs: 60_000 };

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

describe('login rate limit', () => {
  it('blocks an IP after too many failed attempts, with the shared error shape', async () => {
    const app = createTestApp(prisma, {
      rateLimits: { login: { ...WINDOW, limit: 2, onlyFailures: true } },
    });
    const attempt = () =>
      request(app).post('/auth/login').send({ email: account.email, password: 'wrong password!' });

    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    const blocked = await attempt();

    expect(blocked.status).toBe(429);
    expect(apiErrorResponseSchema.parse(blocked.body).error.code).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('does not count successful logins', async () => {
    const app = createTestApp(prisma, {
      rateLimits: { login: { ...WINDOW, limit: 2, onlyFailures: true } },
    });
    await request(app).post('/auth/register').send(account);
    const login = (password: string) =>
      request(app).post('/auth/login').send({ email: account.email, password });

    for (let i = 0; i < 4; i += 1) {
      expect((await login(account.password)).status).toBe(200);
    }

    // The four successes used none of the allowance: two failures still get through.
    expect((await login('wrong password!')).status).toBe(401);
    expect((await login('wrong password!')).status).toBe(401);
    expect((await login('wrong password!')).status).toBe(429);
  });
});

describe('register rate limit', () => {
  it('blocks an IP that creates too many accounts', async () => {
    const app = createTestApp(prisma, { rateLimits: { register: { ...WINDOW, limit: 2 } } });
    const signUp = (n: number) =>
      request(app)
        .post('/auth/register')
        .send({ ...account, email: `user${n}@example.com` });

    expect((await signUp(1)).status).toBe(201);
    expect((await signUp(2)).status).toBe(201);
    expect((await signUp(3)).status).toBe(429);
    expect(await prisma.user.count()).toBe(2);
  });
});

describe('refresh rate limit', () => {
  it('blocks an IP that keeps calling refresh', async () => {
    const app = createTestApp(prisma, { rateLimits: { refresh: { ...WINDOW, limit: 2 } } });

    expect((await request(app).post('/auth/refresh')).status).toBe(401);
    expect((await request(app).post('/auth/refresh')).status).toBe(401);
    expect((await request(app).post('/auth/refresh')).status).toBe(429);
  });
});

describe('limits are separate', () => {
  it('lets other endpoints work while one is blocked', async () => {
    const app = createTestApp(prisma, { rateLimits: { refresh: { ...WINDOW, limit: 1 } } });
    await request(app).post('/auth/refresh');
    expect((await request(app).post('/auth/refresh')).status).toBe(429);

    expect((await request(app).get('/health')).status).toBe(200);
    expect((await request(app).post('/auth/register').send(account)).status).toBe(201);
  });
});
