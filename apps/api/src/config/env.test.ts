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
      CORS_ORIGINS: ['http://localhost:5173'],
      TRUST_PROXY: 0,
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

  it('splits CORS_ORIGINS into a list and trims spaces', () => {
    const env = loadEnv({
      ...valid,
      CORS_ORIGINS: 'https://app.example.com, http://localhost:5173',
    });
    expect(env.CORS_ORIGINS).toEqual(['https://app.example.com', 'http://localhost:5173']);
  });

  it('rejects a CORS origin with a trailing slash or a path', () => {
    expect(() => loadEnv({ ...valid, CORS_ORIGINS: 'https://app.example.com/' })).toThrow(
      /CORS_ORIGINS/,
    );
  });

  it('rejects an empty CORS_ORIGINS', () => {
    expect(() => loadEnv({ ...valid, CORS_ORIGINS: '' })).toThrow(/CORS_ORIGINS/);
  });

  it('reads TRUST_PROXY as a number of proxies', () => {
    expect(loadEnv({ ...valid, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
  });

  it('rejects a negative or non-numeric TRUST_PROXY', () => {
    expect(() => loadEnv({ ...valid, TRUST_PROXY: '-1' })).toThrow(/TRUST_PROXY/);
    expect(() => loadEnv({ ...valid, TRUST_PROXY: 'yes' })).toThrow(/TRUST_PROXY/);
  });
});
