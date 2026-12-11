# ADR 019: Socket.IO server setup for visitor tracking

## Status

Accepted

## Context

Visitor widgets must send events and get acknowledgements. The server must tell who is
connected, survive retries and page navigations, and keep rules out of the socket code.

## Decision

- Socket.IO shares the HTTP server and port with Express. One namespace per kind of client:
  `/visitor` now, `/agent` next.
- **Layers:** the gateway (Socket.IO glue) calls `TrackingService` (rules), which calls
  `TrackingRepository` (database). The service has no Socket.IO import, so it is tested directly.
- **Announcements go through a `TrackingPublisher` interface.** The service says "visitor
  updated" or "visitor left"; the dashboard namespace will implement it in task 3.3.
- **Handshake authentication:** the workspace public key, validated against the database.
  Sockets carry no cookies, so CORS is open at the transport level (widgets run on unknown sites).
- **One event name with an ack.** Every message uses the shared envelope, is validated with the
  contracts schema, and is answered with `{ ok }` or a typed error.
- **Ordered processing:** each connection handles its events through a promise queue.
- **Abuse limits:** 16 KB messages and 60 events per 10 seconds per connection.
- **Presence:** a visit ends 8 seconds after its last connection closes, so page navigations on
  ordinary multi-page sites do not flicker. The timers live in memory.

## Alternatives considered

- **One generic message per event type:** more handlers, and acks differ per type.
- **Rate limiting per IP:** unreliable behind proxies and shared networks; per connection is simpler.
- **Persisting timers (a job queue):** needed only when scaling beyond one process.

## Consequences

- If the server stops, pending end timers are lost. Sessions are still found by `last_seen_at`,
  so stale visits stop appearing as live and nothing stays "live" forever.
- A tiny race exists if a visitor reconnects at the exact moment the grace timer fires: the next
  heartbeat is answered with `NOT_FOUND`, and the widget reconnects to resume the visit.
- Scaling to several servers would need the Socket.IO Redis adapter and shared presence.
