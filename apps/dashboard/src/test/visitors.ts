import type { LiveVisitor } from '@engageflow/contracts';

/** A valid live visitor for tests. Pass only what the test cares about. */
export function makeVisitor(overrides: Partial<LiveVisitor> = {}): LiveVisitor {
  return {
    sessionId: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b',
    visitorId: '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
    currentPath: '/pricing',
    currentPathSince: '2026-12-12T10:00:00.000Z',
    idle: false,
    startedAt: '2026-12-12T09:59:00.000Z',
    lastSeenAt: '2026-12-12T10:00:00.000Z',
    userAgent: null,
    referrer: null,
    ...overrides,
  };
}
