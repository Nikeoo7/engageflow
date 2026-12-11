import { describe, expect, it } from 'vitest';
import { createEventLimiter } from './event-limiter.js';

describe('createEventLimiter', () => {
  it('allows events up to the limit and blocks the next one', () => {
    const allow = createEventLimiter({ limit: 3, windowMs: 1000 }, () => 0);

    expect([allow(), allow(), allow(), allow()]).toEqual([true, true, true, false]);
  });

  it('starts a fresh window once the time is up', () => {
    let time = 0;
    const allow = createEventLimiter({ limit: 1, windowMs: 1000 }, () => time);

    expect(allow()).toBe(true);
    expect(allow()).toBe(false);
    time = 1000;
    expect(allow()).toBe(true);
  });
});
