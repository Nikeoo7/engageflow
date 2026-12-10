import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/engageflow';
const JWT_ACCESS_SECRET = 'a-test-secret-that-is-at-least-32-chars-long';
const valid = { DATABASE_URL, JWT_ACCESS_SECRET };

describe('loadEnv', () => {
  it('applies defaults for everything except the required values', () => {
    expect(loadEnv(valid)).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      LOG_LEVEL: 'info',
      DATABASE_URL,
      JWT_ACCESS_SECRET,
    });
  });

  it('converts PORT from a string to a number', () => {
    expect(loadEnv({ ...valid, PORT: '5001' }).PORT).toBe(5001);
  });

  it('rejects a PORT that is not a number', () => {
    expect(() => loadEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects an empty PORT', () => {
    expect(() => loadEnv({ ...valid, PORT: '' })).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadEnv({ JWT_ACCESS_SECRET })).toThrow(/DATABASE_URL/);
  });

  it('rejects a DATABASE_URL that is not a URL', () => {
    expect(() => loadEnv({ ...valid, DATABASE_URL: 'not a url' })).toThrow(/DATABASE_URL/);
  });

  it('requires JWT_ACCESS_SECRET', () => {
    expect(() => loadEnv({ DATABASE_URL })).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejects a JWT_ACCESS_SECRET shorter than 32 characters', () => {
    expect(() => loadEnv({ ...valid, JWT_ACCESS_SECRET: 'change-me' })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });
});
