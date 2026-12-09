import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('applies defaults when nothing is set', () => {
    expect(loadEnv({})).toEqual({ NODE_ENV: 'development', PORT: 4000, LOG_LEVEL: 'info' });
  });

  it('converts PORT from a string to a number', () => {
    expect(loadEnv({ PORT: '5001' }).PORT).toBe(5001);
  });

  it('rejects a PORT that is not a number', () => {
    expect(() => loadEnv({ PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects an empty PORT', () => {
    expect(() => loadEnv({ PORT: '' })).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadEnv({ NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});
