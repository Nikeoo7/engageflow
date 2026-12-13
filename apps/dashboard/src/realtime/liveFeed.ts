import type { LiveVisitor } from '@engageflow/contracts';

export interface FeedSink {
  snapshot(visitors: LiveVisitor[]): void;
  updated(visitor: LiveVisitor): void;
  left(sessionId: string): void;
}

type Pending = { kind: 'updated'; visitor: LiveVisitor } | { kind: 'left'; sessionId: string };

/**
 * Makes sure the dashboard never misses a change between "open the socket" and "the list arrived".
 *
 * The socket opens first, so changes can arrive while the list is still loading. They are held
 * back, then applied in order right after the list. Applying them before the list would let the
 * list overwrite them. Call `reset()` whenever the connection drops: after reconnecting the
 * list must be loaded again, because changes were missed while offline.
 */
export class LiveFeed {
  private pending: Pending[] | null = [];

  constructor(private readonly sink: FeedSink) {}

  reset(): void {
    this.pending = [];
  }

  applySnapshot(visitors: LiveVisitor[]): void {
    this.sink.snapshot(visitors);
    for (const change of this.pending ?? []) this.apply(change);
    this.pending = null;
  }

  onUpdated(visitor: LiveVisitor): void {
    this.handle({ kind: 'updated', visitor });
  }

  onLeft(sessionId: string): void {
    this.handle({ kind: 'left', sessionId });
  }

  private handle(change: Pending): void {
    if (this.pending) this.pending.push(change);
    else this.apply(change);
  }

  private apply(change: Pending): void {
    if (change.kind === 'updated') this.sink.updated(change.visitor);
    else this.sink.left(change.sessionId);
  }
}
