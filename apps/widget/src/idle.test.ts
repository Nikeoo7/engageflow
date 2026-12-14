import { IDLE_AFTER_MS } from '@engageflow/contracts';
import { describe, expect, it } from 'vitest';
import { DEFAULT_IDLE_AFTER_MS, IdleMonitor } from './idle.js';

function setup(isHidden?: () => boolean) {
  let time = 1_000_000;
  const monitor = new IdleMonitor({ now: () => time, ...(isHidden ? { isHidden } : {}) });
  return {
    monitor,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe('IdleMonitor', () => {
  it('uses the same idle limit as the server expects', () => {
    expect(DEFAULT_IDLE_AFTER_MS).toBe(IDLE_AFTER_MS);
  });

  it('starts active', () => {
    expect(setup().monitor.isIdle()).toBe(false);
  });

  it('becomes idle after the limit without activity', () => {
    const { monitor, advance } = setup();

    advance(IDLE_AFTER_MS - 1);
    expect(monitor.isIdle()).toBe(false);

    advance(1);
    expect(monitor.isIdle()).toBe(true);
  });

  it('becomes active again after any activity', () => {
    const { monitor, advance } = setup();
    advance(IDLE_AFTER_MS * 2);
    expect(monitor.isIdle()).toBe(true);

    monitor.activity();

    expect(monitor.isIdle()).toBe(false);
  });

  it('counts a hidden tab as idle straight away', () => {
    let hidden = true;
    const { monitor } = setup(() => hidden);
    expect(monitor.isIdle()).toBe(true);

    hidden = false;
    expect(monitor.isIdle()).toBe(false);
  });
});
