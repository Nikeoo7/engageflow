import { describe, expect, it } from 'vitest';
import {
  agentHandshakeSchema,
  HEARTBEAT_INTERVAL_MS,
  IDLE_AFTER_MS,
  PRESENCE_TIMEOUT_MS,
  publicKeySchema,
  trackerEventSchema,
  visitorHandshakeSchema,
  visitorLeftEventSchema,
} from './tracking.js';

const ID = '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b';
const OTHER_ID = '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f';
const SENT_AT = '2026-12-11T10:00:00.000Z';

function event(type: string, payload: unknown) {
  return { id: ID, type, sentAt: SENT_AT, payload };
}

describe('trackerEventSchema', () => {
  it('accepts a page view', () => {
    const parsed = trackerEventSchema.parse(event('page_view', { path: '/pricing' }));
    expect(parsed.type).toBe('page_view');
  });

  it('accepts a click with and without a label', () => {
    expect(
      trackerEventSchema.safeParse(
        event('click', { path: '/', tag: 'button', label: 'Book a demo' }),
      ).success,
    ).toBe(true);
    expect(trackerEventSchema.safeParse(event('click', { path: '/', tag: 'button' })).success).toBe(
      true,
    );
  });

  it('accepts a heartbeat that says whether the visitor is idle', () => {
    expect(trackerEventSchema.safeParse(event('heartbeat', { idle: true })).success).toBe(true);
    expect(trackerEventSchema.safeParse(event('heartbeat', {})).success).toBe(false);
  });

  it('requires a path that starts with a slash', () => {
    expect(trackerEventSchema.safeParse(event('page_view', { path: 'pricing' })).success).toBe(
      false,
    );
  });

  it('rejects an unknown event type', () => {
    expect(trackerEventSchema.safeParse(event('keystroke', { key: 'a' })).success).toBe(false);
  });

  it('rejects an event id that is not a UUID', () => {
    const bad = { ...event('page_view', { path: '/' }), id: 'not-a-uuid' };
    expect(trackerEventSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects an oversized click label', () => {
    const label = 'x'.repeat(101);
    expect(
      trackerEventSchema.safeParse(event('click', { path: '/', tag: 'a', label })).success,
    ).toBe(false);
  });
});

describe('visitorHandshakeSchema', () => {
  const key = `ef_${'a'.repeat(32)}`;

  it('accepts a valid handshake', () => {
    expect(
      visitorHandshakeSchema.safeParse({ publicKey: key, anonymousId: ID, sessionId: OTHER_ID })
        .success,
    ).toBe(true);
  });

  it('rejects a malformed public key', () => {
    expect(publicKeySchema.safeParse('ef_short').success).toBe(false);
    expect(publicKeySchema.safeParse(`xx_${'a'.repeat(32)}`).success).toBe(false);
  });
});

describe('visitorLeftEventSchema', () => {
  it('carries the session id', () => {
    const left = visitorLeftEventSchema.safeParse(event('visitor.left', { sessionId: ID }));
    expect(left.success).toBe(true);
  });
});

describe('timing constants', () => {
  it('tolerate at least two missed heartbeats before a visitor counts as gone', () => {
    expect(PRESENCE_TIMEOUT_MS).toBeGreaterThanOrEqual(2 * HEARTBEAT_INTERVAL_MS);
  });

  it('detect idleness before a visitor would be considered gone', () => {
    expect(IDLE_AFTER_MS).toBeLessThan(PRESENCE_TIMEOUT_MS);
  });
});

describe('agentHandshakeSchema', () => {
  it('accepts a token and a workspace id', () => {
    expect(agentHandshakeSchema.safeParse({ accessToken: 'abc', workspaceId: ID }).success).toBe(
      true,
    );
  });

  it('rejects a missing token or a workspace id that is not a uuid', () => {
    expect(agentHandshakeSchema.safeParse({ workspaceId: ID }).success).toBe(false);
    expect(agentHandshakeSchema.safeParse({ accessToken: 'abc', workspaceId: '1' }).success).toBe(
      false,
    );
  });
});
