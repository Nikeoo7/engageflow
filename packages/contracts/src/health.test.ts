import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('accepts status ok with an ISO timestamp', () => {
    const result = healthResponseSchema.safeParse({
      status: 'ok',
      time: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('rejects any other status', () => {
    const result = healthResponseSchema.safeParse({
      status: 'degraded',
      time: new Date().toISOString(),
    });
    expect(result.success).toBe(false);
  });

  it('rejects a non-ISO time', () => {
    const result = healthResponseSchema.safeParse({ status: 'ok', time: 'yesterday' });
    expect(result.success).toBe(false);
  });
});
