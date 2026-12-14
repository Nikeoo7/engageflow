import type { Rule } from '@engageflow/contracts';
import { describe, expect, it } from 'vitest';
import { RuleCache } from './rule-cache.js';

const rules = [{ id: 'r1' }] as unknown as Rule[];

function setup(ttlMs = 5000) {
  let time = 0;
  let loads = 0;
  let fail = false;
  const cache = new RuleCache(
    async () => {
      loads++;
      if (fail) throw new Error('database down');
      return rules;
    },
    ttlMs,
    () => time,
  );
  return {
    cache,
    loads: () => loads,
    advance: (ms: number) => {
      time += ms;
    },
    failNext: () => {
      fail = true;
    },
    recover: () => {
      fail = false;
    },
  };
}

describe('RuleCache', () => {
  it('reads once and reuses the result within the TTL', async () => {
    const { cache, loads } = setup();

    await cache.get('w1');
    await cache.get('w1');

    expect(loads()).toBe(1);
  });

  it('reads again after the TTL', async () => {
    const { cache, loads, advance } = setup(5000);
    await cache.get('w1');

    advance(5000);
    await cache.get('w1');

    expect(loads()).toBe(2);
  });

  it('keeps workspaces apart', async () => {
    const { cache, loads } = setup();

    await cache.get('w1');
    await cache.get('w2');

    expect(loads()).toBe(2);
  });

  it('shares one read between simultaneous callers', async () => {
    const { cache, loads } = setup();

    await Promise.all([cache.get('w1'), cache.get('w1'), cache.get('w1')]);

    expect(loads()).toBe(1);
  });

  it('does not remember a failed read', async () => {
    const { cache, loads, failNext, recover } = setup();
    failNext();
    await expect(cache.get('w1')).rejects.toThrow('database down');

    recover();
    await expect(cache.get('w1')).resolves.toEqual(rules);

    expect(loads()).toBe(2);
  });

  it('is switched off by a TTL of zero', async () => {
    const { cache, loads } = setup(0);

    await cache.get('w1');
    await cache.get('w1');

    expect(loads()).toBe(2);
  });
});
