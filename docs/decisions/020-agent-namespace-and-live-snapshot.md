# ADR 020: Agent namespace, workspace rooms and the live snapshot

## Status

Accepted

## Context

Dashboards need to see visitors arrive, move and leave without refreshing, and only for
workspaces they belong to.

## Decision

- A second namespace, `/agent`, for dashboards. The handshake carries the access token and the
  workspace id. The server verifies the token and reads the membership from the database,
  the same rules as the REST API. Non-members get "not found".
- **One room per workspace** (`workspace:<id>`). Publishing to a room means a dashboard can
  never receive another workspace's visitors, even by mistake in a handler.
- **Publisher implementation:** `createSocketPublisher` implements the `TrackingPublisher`
  interface from ADR 019. The tracking service did not change.
- **Snapshot plus stream:** `GET /workspaces/:id/visitors/live` gives the current list. Updates
  carry the full visitor, so the dashboard replaces by `sessionId` with no merging.
- The snapshot only returns visits seen in the last 45 seconds, so stale rows disappear
  even if an end timer was lost.

## Alternatives considered

- **Sending the list over the socket on connect:** works, but a REST endpoint is easier to test,
  cache, and reuse.
- **Sending only the changed fields:** smaller messages, but the dashboard must merge and can drift.
- **Checking the token on every socket message:** dashboards send none, so there is nothing to check.

## Consequences

- A socket stays connected after its access token expires (15 minutes). Revoking membership does not
  disconnect a connected dashboard. The dashboard reconnects when it refreshes its token, and a later
  step can disconnect sockets when a membership is removed.
- Several servers would need the Redis adapter so rooms span processes.
