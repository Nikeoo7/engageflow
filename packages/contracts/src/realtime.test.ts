import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ackSchema, defineEvent } from './realtime.js';

const pingEvent = defineEvent('ping', z.object({ note: z.string() }));

const validEvent = () => ({
  id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b',
  type: 'ping',
  sentAt: new Date().toISOString(),
  payload: { note: 'hello' },
});

describe('defineEvent', () => {
  it('accepts a valid envelope and payload', () => {
    expect(pingEvent.safeParse(validEvent()).success).toBe(true);
  });

  it('rejects an event with the wrong type', () => {
    expect(pingEvent.safeParse({ ...validEvent(), type: 'pong' }).success).toBe(false);
  });

  it('rejects an id that is not a UUID', () => {
    expect(pingEvent.safeParse({ ...validEvent(), id: '123' }).success).toBe(false);
  });

  it('rejects an invalid payload', () => {
    expect(pingEvent.safeParse({ ...validEvent(), payload: { note: 5 } }).success).toBe(false);
  });
});

describe('ackSchema', () => {
  it('accepts a success ack', () => {
    expect(ackSchema.safeParse({ ok: true }).success).toBe(true);
  });

  it('accepts a failure ack with a typed error', () => {
    const result = ackSchema.safeParse({
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Bad event' },
    });
    expect(result.success).toBe(true);
  });

  it('rejects a failure ack without an error', () => {
    expect(ackSchema.safeParse({ ok: false }).success).toBe(false);
  });
});
