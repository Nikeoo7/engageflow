import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema } from '@engageflow/contracts';
import { createTestApp, TEST_ORIGIN } from './test/app.js';
import { createTestPrisma } from './test/db.js';

const prisma = createTestPrisma();
const app = createTestApp(prisma);
const EVIL_ORIGIN = 'https://evil.example.com';

afterAll(async () => {
  await prisma.$disconnect();
});

describe('security headers', () => {
  it('sets helmet defaults', async () => {
    const res = await request(app).get('/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('CORS', () => {
  it('answers the preflight of an allowed origin and allows cookies', async () => {
    const res = await request(app)
      .options('/auth/refresh')
      .set('Origin', TEST_ORIGIN)
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(TEST_ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not grant access to an unknown origin', async () => {
    const res = await request(app).get('/health').set('Origin', EVIL_ORIGIN);

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('origin check on /auth POST requests', () => {
  it.each(['/auth/register', '/auth/login', '/auth/refresh', '/auth/logout'])(
    'rejects %s from an unknown origin with 403',
    async (path) => {
      const res = await request(app).post(path).set('Origin', EVIL_ORIGIN).send({});

      expect(res.status).toBe(403);
      expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('FORBIDDEN');
    },
  );

  it('lets the dashboard origin through to the normal checks', async () => {
    const res = await request(app).post('/auth/refresh').set('Origin', TEST_ORIGIN);

    // No cookie, so the normal answer is 401, not the origin check's 403.
    expect(res.status).toBe(401);
  });

  it('lets requests without an Origin header through (curl, server-to-server)', async () => {
    const res = await request(app).post('/auth/refresh');

    expect(res.status).toBe(401);
  });
});
