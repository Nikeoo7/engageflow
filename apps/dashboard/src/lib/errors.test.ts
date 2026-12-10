import { describe, expect, it } from 'vitest';
import { getErrorMessage } from './errors';

describe('getErrorMessage', () => {
  it('uses the message from the API error shape', () => {
    const error = {
      status: 401,
      data: { error: { code: 'UNAUTHENTICATED', message: 'Invalid email or password' } },
    };
    expect(getErrorMessage(error)).toBe('Invalid email or password');
  });

  it('explains a network failure', () => {
    expect(getErrorMessage({ status: 'FETCH_ERROR', error: 'Failed to fetch' })).toMatch(
      /cannot reach the server/i,
    );
  });

  it('falls back to a generic message', () => {
    expect(getErrorMessage({ status: 500, data: 'oops' })).toMatch(/something went wrong/i);
    expect(getErrorMessage(undefined)).toMatch(/something went wrong/i);
  });
});
