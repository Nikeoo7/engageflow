import { HEARTBEAT_INTERVAL_MS, trackerEventSchema } from '@engageflow/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HEARTBEAT_MS, Tracker } from './tracker.js';

const NOW = new Date('2026-12-11T10:00:00.000Z');

let sent: unknown[];
let disconnected: boolean;
let counter: number;

function makeTracker(isIdle?: () => boolean) {
  return new Tracker({
    socket: {
      emit: (_name, message) => sent.push(message),
      disconnect: () => {
        disconnected = true;
      },
    },
    // Valid, distinct uuids so the messages can be checked against the real schema.
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    now: () => NOW,
    ...(isIdle ? { isIdle } : {}),
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  disconnected = false;
  counter = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Tracker', () => {
  it('uses the same heartbeat interval as the server expects', () => {
    expect(DEFAULT_HEARTBEAT_MS).toBe(HEARTBEAT_INTERVAL_MS);
  });

  it('sends a page view when it starts', () => {
    makeTracker().start('/pricing');

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'page_view', payload: { path: '/pricing' } });
  });

  it('ignores a repeat of the current page but reports a new one', () => {
    const tracker = makeTracker();
    tracker.start('/a');

    tracker.pageView('/a');
    tracker.pageView('/b');

    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ payload: { path: '/b' } });
  });

  it('sends a heartbeat every interval', () => {
    makeTracker().start('/a');

    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS * 2);

    const heartbeats = sent.filter((m) => (m as { type: string }).type === 'heartbeat');
    expect(heartbeats).toHaveLength(2);
    expect(heartbeats[0]).toMatchObject({ payload: { idle: false } });
  });

  it('reports idle when told the visitor is idle', () => {
    makeTracker(() => true).start('/a');

    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS);

    expect(sent.at(-1)).toMatchObject({ type: 'heartbeat', payload: { idle: true } });
  });

  it('stops the heartbeat and disconnects', () => {
    const tracker = makeTracker();
    tracker.start('/a');

    tracker.stop();
    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS * 3);

    expect(sent).toHaveLength(1);
    expect(disconnected).toBe(true);
  });

  it('produces messages the server accepts', () => {
    const tracker = makeTracker();
    tracker.start('/pricing');
    tracker.click('/pricing', 'button', 'Book a demo');
    tracker.click('/pricing', 'a');
    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS);

    expect(sent).toHaveLength(4);
    for (const message of sent) {
      expect(trackerEventSchema.safeParse(message).success).toBe(true);
    }
  });
});
