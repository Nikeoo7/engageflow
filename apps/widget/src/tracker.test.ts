import { HEARTBEAT_INTERVAL_MS, trackerEventSchema } from '@engageflow/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HEARTBEAT_MS, Tracker, type AckLike } from './tracker.js';

const NOW = new Date('2026-12-11T10:00:00.000Z');

interface Sent {
  id: string;
  type: string;
  payload: Record<string, unknown>;
}

let sent: Sent[];
let reconnects: number;
let closed: boolean;
let counter: number;

function setup(
  options: {
    respond?: (message: Sent) => AckLike | Promise<AckLike>;
    isIdle?: () => boolean;
    maxQueue?: number;
  } = {},
) {
  const tracker = new Tracker({
    send: async (message) => {
      sent.push(message as Sent);
      return options.respond ? options.respond(message as Sent) : { ok: true };
    },
    reconnect: () => {
      reconnects++;
    },
    close: () => {
      closed = true;
    },
    // Valid, distinct uuids so the messages can be checked against the real schema.
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    now: () => NOW,
    ...(options.isIdle ? { isIdle: options.isIdle } : {}),
    ...(options.maxQueue ? { maxQueue: options.maxQueue } : {}),
  });
  return tracker;
}

/** Lets pending promises (the sends) finish. */
const settle = () => vi.advanceTimersByTimeAsync(0);
const ofType = (type: string) => sent.filter((m) => m.type === type);

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  reconnects = 0;
  closed = false;
  counter = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('page views and clicks', () => {
  it('uses the same heartbeat interval as the server expects', () => {
    expect(DEFAULT_HEARTBEAT_MS).toBe(HEARTBEAT_INTERVAL_MS);
  });

  it('holds events until the connection opens, then sends them in order', async () => {
    const tracker = setup();
    tracker.start('/pricing');
    tracker.click('/pricing', 'button', 'Book a demo');
    await settle();
    expect(sent).toHaveLength(0);

    tracker.setConnected(true);
    await settle();

    expect(sent.map((m) => m.type)).toEqual(['page_view', 'click']);
    expect(sent[0]?.payload).toEqual({ path: '/pricing' });
  });

  it('ignores a repeat of the current page but reports a new one', async () => {
    const tracker = setup();
    tracker.setConnected(true);
    tracker.start('/a');

    tracker.pageView('/a');
    tracker.pageView('/b');
    await settle();

    expect(ofType('page_view').map((m) => m.payload['path'])).toEqual(['/a', '/b']);
  });

  it('does not send an acknowledged event again', async () => {
    const tracker = setup();
    tracker.setConnected(true);
    tracker.start('/a');
    await settle();

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);

    expect(ofType('page_view')).toHaveLength(1);
  });

  it('keeps an event whose send failed and retries it later with the same id', async () => {
    let attempts = 0;
    const tracker = setup({
      respond: (m) => {
        if (m.type === 'page_view' && ++attempts === 1) throw new Error('timed out');
        return { ok: true };
      },
    });
    tracker.setConnected(true);
    tracker.start('/a');
    await settle();
    expect(ofType('page_view')).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

    const views = ofType('page_view');
    expect(views).toHaveLength(2);
    expect(views[1]?.id).toBe(views[0]?.id);
  });

  it('keeps events in order when the first one has to wait', async () => {
    let attempts = 0;
    const tracker = setup({
      respond: (m) => {
        if (m.type === 'page_view' && ++attempts === 1)
          return { ok: false, error: { code: 'RATE_LIMITED' } };
        return { ok: true };
      },
    });
    tracker.setConnected(true);
    tracker.start('/a');
    tracker.click('/a', 'a');
    await settle();
    expect(sent.map((m) => m.type)).toEqual(['page_view']); // the click waits behind it

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

    // The click was never sent ahead of the page view that came before it.
    expect(sent.filter((m) => m.type !== 'heartbeat').map((m) => m.type)).toEqual([
      'page_view',
      'page_view',
      'click',
    ]);
  });

  it('drops an event the server will never accept', async () => {
    let first = true;
    const tracker = setup({
      respond: (m) => {
        if (m.type === 'page_view' && first) {
          first = false;
          return { ok: false, error: { code: 'VALIDATION_ERROR' } };
        }
        return { ok: true };
      },
    });
    tracker.setConnected(true);
    tracker.start('/a');
    await settle();

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);

    expect(ofType('page_view')).toHaveLength(1);
  });

  it('keeps only the newest events while offline', async () => {
    const tracker = setup({ maxQueue: 3 });
    for (const path of ['/a', '/b', '/c', '/d']) tracker.pageView(path);

    tracker.setConnected(true);
    await settle();

    expect(ofType('page_view').map((m) => m.payload['path'])).toEqual(['/b', '/c', '/d']);
  });
});

describe('when the server does not know the visit', () => {
  it('reconnects and then sends the same event again', async () => {
    let first = true;
    const tracker = setup({
      respond: (m) => {
        if (m.type === 'page_view' && first) {
          first = false;
          return { ok: false, error: { code: 'NOT_FOUND' } };
        }
        return { ok: true };
      },
    });
    tracker.setConnected(true);
    tracker.start('/a');
    await settle();
    expect(reconnects).toBe(1);

    tracker.setConnected(false); // the reconnect closes the connection...
    tracker.setConnected(true); // ...and opens a new one
    await settle();

    const views = ofType('page_view');
    expect(views).toHaveLength(2);
    expect(views[1]?.id).toBe(views[0]?.id);
  });

  it('gives up on an event after three reconnects instead of looping forever', async () => {
    const tracker = setup({ respond: () => ({ ok: false, error: { code: 'NOT_FOUND' } }) });
    tracker.setConnected(true);
    tracker.start('/a');
    await settle();

    for (let i = 0; i < 5; i++) {
      tracker.setConnected(false);
      tracker.setConnected(true);
      await settle();
    }

    expect(reconnects).toBe(3);
    expect(ofType('page_view')).toHaveLength(4);
  });

  it('reconnects when a heartbeat is answered with not found', async () => {
    const tracker = setup({
      respond: (m) =>
        m.type === 'heartbeat' ? { ok: false, error: { code: 'NOT_FOUND' } } : { ok: true },
    });
    tracker.setConnected(true);
    tracker.start('/a');

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

    expect(reconnects).toBe(1);
  });
});

describe('heartbeats and idle', () => {
  it('sends a heartbeat every interval while connected', async () => {
    const tracker = setup();
    tracker.setConnected(true);
    tracker.start('/a');

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);

    expect(ofType('heartbeat')).toHaveLength(2);
    expect(ofType('heartbeat')[0]?.payload).toEqual({ idle: false });
  });

  it('does not queue heartbeats while offline', async () => {
    const tracker = setup();
    tracker.start('/a');

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);
    tracker.setConnected(true);
    await settle();

    expect(ofType('heartbeat')).toHaveLength(0);
  });

  it('reports idle when told the visitor is idle', async () => {
    const tracker = setup({ isIdle: () => true });
    tracker.setConnected(true);
    tracker.start('/a');

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

    expect(ofType('heartbeat')[0]?.payload).toEqual({ idle: true });
  });

  it('reports activity at once after an idle heartbeat, not at the next interval', async () => {
    let idle = true;
    const tracker = setup({ isIdle: () => idle });
    tracker.setConnected(true);
    tracker.start('/a');
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
    expect(ofType('heartbeat')).toHaveLength(1);

    idle = false;
    tracker.onActivity();
    await settle();

    expect(ofType('heartbeat')).toHaveLength(2);
    expect(ofType('heartbeat')[1]?.payload).toEqual({ idle: false });
  });

  it('sends nothing extra for activity while the visitor is already active', async () => {
    const tracker = setup();
    tracker.setConnected(true);
    tracker.start('/a');
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

    tracker.onActivity();
    tracker.onActivity();
    await settle();

    expect(ofType('heartbeat')).toHaveLength(1);
  });
});

describe('general', () => {
  it('stops the timer and closes the connection', async () => {
    const tracker = setup();
    tracker.setConnected(true);
    tracker.start('/a');
    await settle();

    tracker.stop();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);

    expect(sent).toHaveLength(1);
    expect(closed).toBe(true);
  });

  it('produces messages the server accepts', async () => {
    const tracker = setup();
    tracker.setConnected(true);
    tracker.start('/pricing');
    tracker.click('/pricing', 'button', 'Book a demo');
    tracker.click('/pricing', 'a');
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

    expect(sent.length).toBeGreaterThanOrEqual(4);
    for (const message of sent) {
      expect(trackerEventSchema.safeParse({ ...message, sentAt: NOW.toISOString() }).success).toBe(
        true,
      );
    }
  });
});
