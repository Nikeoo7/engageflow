import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiErrorResponseSchema } from '@engageflow/contracts';
import { createLogger } from '../../logger.js';
import { AppError } from '../errors.js';
import { createErrorHandler } from './error-handler.js';

function appThatThrows(error: unknown) {
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.use(createErrorHandler(createLogger('silent')));
  return app;
}

describe('error handler', () => {
  it('returns the status and code of an AppError', async () => {
    const res = await request(appThatThrows(new AppError('FORBIDDEN', 'Not allowed'))).get('/boom');

    expect(res.status).toBe(403);
    const body = apiErrorResponseSchema.parse(res.body);
    expect(body.error).toEqual({ code: 'FORBIDDEN', message: 'Not allowed' });
  });

  it('includes details when an AppError has them', async () => {
    const error = new AppError('CONFLICT', 'Email already used', { field: 'email' });
    const res = await request(appThatThrows(error)).get('/boom');

    expect(res.status).toBe(409);
    expect(apiErrorResponseSchema.parse(res.body).error.details).toEqual({ field: 'email' });
  });

  it('turns a Zod error into a 400 validation error', async () => {
    const zodError = z.object({ email: z.string() }).safeParse({}).error;
    const res = await request(appThatThrows(zodError)).get('/boom');

    expect(res.status).toBe(400);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });

  it('hides the message of an unexpected error', async () => {
    const res = await request(appThatThrows(new Error('database password is hunter2'))).get(
      '/boom',
    );

    expect(res.status).toBe(500);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });
});
