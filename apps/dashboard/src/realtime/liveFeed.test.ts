import { describe, expect, it } from 'vitest';
import { makeVisitor } from '../test/visitors';
import { LiveFeed } from './liveFeed';

const A = '00000000-0000-4000-8000-00000000000a';

function setup() {
  const calls: string[] = [];
  const feed = new LiveFeed({
    snapshot: (visitors) => calls.push(`snapshot:${visitors.length}`),
    updated: (visitor) => calls.push(`updated:${visitor.currentPath}`),
    left: (sessionId) => calls.push(`left:${sessionId}`),
  });
  return { feed, calls };
}

describe('LiveFeed', () => {
  it('holds changes back until the list has loaded, then applies them in order', () => {
    const { feed, calls } = setup();

    feed.onUpdated(makeVisitor({ currentPath: '/a' }));
    feed.onLeft(A);
    expect(calls).toEqual([]);

    feed.applySnapshot([makeVisitor()]);

    expect(calls).toEqual(['snapshot:1', 'updated:/a', `left:${A}`]);
  });

  it('applies changes straight away once the list has loaded', () => {
    const { feed, calls } = setup();
    feed.applySnapshot([]);

    feed.onUpdated(makeVisitor({ currentPath: '/b' }));

    expect(calls).toEqual(['snapshot:0', 'updated:/b']);
  });

  it('starts holding changes back again after a reset (a reconnect)', () => {
    const { feed, calls } = setup();
    feed.applySnapshot([]);

    feed.reset();
    feed.onUpdated(makeVisitor({ currentPath: '/c' }));
    expect(calls).toEqual(['snapshot:0']);

    feed.applySnapshot([makeVisitor()]);
    expect(calls).toEqual(['snapshot:0', 'snapshot:1', 'updated:/c']);
  });
});
