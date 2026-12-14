import type { Intervention } from '@engageflow/contracts';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPACING, maySendAnother } from './spacing.js';

const CREATED = '2026-12-14T10:00:00.000Z';
const after = (ms: number) => new Date(new Date(CREATED).getTime() + ms);

function intervention(overrides: Partial<Intervention> = {}): Intervention {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    ruleId: '00000000-0000-4000-8000-000000000002',
    sessionId: '00000000-0000-4000-8000-000000000003',
    visitorId: '00000000-0000-4000-8000-000000000004',
    createdAt: CREATED,
    shownAt: null,
    clickedAt: null,
    dismissedAt: null,
    ...overrides,
  };
}

describe('maySendAnother', () => {
  it('allows the first message', () => {
    expect(maySendAnother(null, after(0))).toBe(true);
  });

  it('waits for the minimum gap, then allows an unanswered message that was never shown', () => {
    expect(maySendAnother(intervention(), after(DEFAULT_SPACING.minGapMs - 1))).toBe(false);
    expect(maySendAnother(intervention(), after(DEFAULT_SPACING.minGapMs))).toBe(true);
  });

  it('blocks while the previous message is still open, even after the gap', () => {
    const open = intervention({ shownAt: after(1000).toISOString() });

    expect(maySendAnother(open, after(120_000))).toBe(false);
  });

  it('allows another message once the previous one was clicked or dismissed', () => {
    const shown = after(1000).toISOString();

    expect(maySendAnother(intervention({ shownAt: shown, clickedAt: shown }), after(61_000))).toBe(
      true,
    );
    expect(
      maySendAnother(intervention({ shownAt: shown, dismissedAt: shown }), after(61_000)),
    ).toBe(true);
  });

  it('stops being blocked by an open message that was ignored for a long time', () => {
    const open = intervention({ shownAt: after(1000).toISOString() });

    expect(maySendAnother(open, after(DEFAULT_SPACING.openPopupMaxMs - 1))).toBe(false);
    expect(maySendAnother(open, after(DEFAULT_SPACING.openPopupMaxMs))).toBe(true);
  });
});
