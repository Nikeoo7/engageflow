export interface EventLimit {
  /** Events allowed per connection within one window. */
  limit: number;
  windowMs: number;
}

// Heartbeats, page views and clicks together stay far below this for a real visitor.
export const DEFAULT_EVENT_LIMIT: EventLimit = { limit: 60, windowMs: 10_000 };

/**
 * A simple per-connection counter. The public key is not a secret, so anyone can open a
 * connection; this stops a single connection from flooding the server.
 * Returns a function that answers "may this event be processed?".
 */
export function createEventLimiter(
  config: EventLimit,
  now: () => number = Date.now,
): () => boolean {
  let windowStart = now();
  let count = 0;
  return () => {
    const current = now();
    if (current - windowStart >= config.windowMs) {
      windowStart = current;
      count = 0;
    }
    count += 1;
    return count <= config.limit;
  };
}
