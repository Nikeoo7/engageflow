import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, healthResponseSchema } from '@engageflow/contracts';
import { createApp } from './app.js';
import { createLogger } from './logger.js';

const app = createApp({ logger: createLogger('silent') });

describe('GET /health', () => {
  it('returns status ok in the shared contract shape', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body).status).toBe('ok');
  });
});

describe('unknown routes', () => {
  it('return a 404 in the shared error shape', async () => {
    const res = await request(app).get('/nope');

    expect(res.status).toBe(404);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('NOT_FOUND');
  });
});

describe('request bodies', () => {
  it('reject malformed JSON with a 400', async () => {
    const res = await request(app)
      .post('/anything')
      .set('Content-Type', 'application/json')
      .send('{bad json');

    expect(res.status).toBe(400);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });
});
