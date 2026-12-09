# ADR 003: Socket.IO for real-time

**Status:** Accepted

## Context

We need rooms, acknowledgements, reconnection and heartbeats for visitor tracking and chat.

## Decision

Use Socket.IO. Event validation (Zod), idempotency and catch-up after disconnect are still implemented by the application.

## Alternatives considered

Raw `ws` (more control, but rooms, acks and reconnection must be rebuilt).

## Consequences

Less transport code, but a larger client and a custom protocol on top of WebSocket. Catch-up replays from the database, not from Socket.IO state.
