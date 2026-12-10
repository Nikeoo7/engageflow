import { describe, expect, it } from 'vitest';
import { readCookie } from './refresh-cookie.js';

describe('readCookie', () => {
  it('finds a cookie among several', () => {
    expect(readCookie('a=1; refresh_token=abc; b=2', 'refresh_token')).toBe('abc');
  });

  it('returns undefined when the cookie or header is missing', () => {
    expect(readCookie(undefined, 'refresh_token')).toBeUndefined();
    expect(readCookie('a=1', 'refresh_token')).toBeUndefined();
  });

  it('does not match a cookie whose name only ends the same way', () => {
    expect(readCookie('not_refresh_token=x', 'refresh_token')).toBeUndefined();
  });

  it('returns undefined for a badly encoded value instead of throwing', () => {
    expect(readCookie('refresh_token=%E0%A4%A', 'refresh_token')).toBeUndefined();
  });
});
