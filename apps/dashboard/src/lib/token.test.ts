import { describe, expect, it } from 'vitest';
import { isTokenExpired } from './token';

const NOW_MS = Date.UTC(2026, 11, 10, 12, 0, 0);
const NOW_S = NOW_MS / 1000;

function makeToken(payload: object): string {
  const encoded = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `header.${encoded}.signature`;
}

describe('isTokenExpired', () => {
  it('is false for a token with plenty of time left', () => {
    expect(isTokenExpired(makeToken({ exp: NOW_S + 600 }), 30, NOW_MS)).toBe(false);
  });

  it('is true for a token that has expired', () => {
    expect(isTokenExpired(makeToken({ exp: NOW_S - 1 }), 30, NOW_MS)).toBe(true);
  });

  it('is true when the token expires within the safety margin', () => {
    expect(isTokenExpired(makeToken({ exp: NOW_S + 10 }), 30, NOW_MS)).toBe(true);
  });

  it('is true when there is no exp claim', () => {
    expect(isTokenExpired(makeToken({ sub: 'x' }), 30, NOW_MS)).toBe(true);
  });

  it('is true for garbage', () => {
    expect(isTokenExpired('not-a-jwt', 30, NOW_MS)).toBe(true);
    expect(isTokenExpired('a.%%%.c', 30, NOW_MS)).toBe(true);
  });
});
