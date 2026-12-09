import { describe, expect, it } from 'vitest';
import { apiErrorResponseSchema } from './errors.js';

describe('apiErrorResponseSchema', () => {
  it('accepts a well-formed error response', () => {
    const result = apiErrorResponseSchema.safeParse({
      error: { code: 'NOT_FOUND', message: 'Lead not found' },
    });
    expect(result.success).toBe(true);
  });

  it('accepts optional details', () => {
    const result = apiErrorResponseSchema.safeParse({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid', details: { field: 'email' } },
    });
    expect(result.success).toBe(true);
  });

  it('rejects an unknown error code', () => {
    const result = apiErrorResponseSchema.safeParse({
      error: { code: 'SOMETHING_ELSE', message: 'Nope' },
    });
    expect(result.success).toBe(false);
  });

  it('rejects an empty message', () => {
    const result = apiErrorResponseSchema.safeParse({
      error: { code: 'FORBIDDEN', message: '' },
    });
    expect(result.success).toBe(false);
  });
});
