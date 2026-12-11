# ADR 018: Tracking data model

## Status

Accepted

## Context

Widgets on customers' websites report what visitors do. The data comes from browsers anyone
can script, over connections that drop and retry, and it must stay separated per workspace.

## Decision

- **Identity:** `visitors` (one per anonymous browser id), `visitor_sessions` (one per tab visit)
  and `events`. No names, emails, IP addresses or typed text are stored.
- **Browser-made ids are not primary keys.** Rows have their own UUID v7 id. The browser's id
  is stored beside it and is unique only per workspace (`workspace_id` plus the browser id).
  A hostile or buggy widget therefore cannot collide with, block or probe another workspace.
- **Idempotency:** an event insert uses `ON CONFLICT DO NOTHING` on `(workspace_id, client_event_id)`.
  A retry is acknowledged as success and changes nothing, including the visitor's current page.
- **Session ownership:** a session id can only be resumed by the visitor that created it.
- **Presence:** heartbeats update `last_seen_at` and the idle flag on the session. They are not
  stored as events, which would add thousands of useless rows.
- **Time on page** uses the server's clock, so a visitor's wrong clock cannot distort it. The
  widget's own timestamp (`sent_at`) is kept for information only.
- **Every repository method takes `workspaceId`** and uses it in the query.

## Alternatives considered

- **Use the browser's ids as primary keys:** simpler, but a global collision space across tenants.
- **Store heartbeats as events:** a full history of presence, at the price of table size.
- **Composite foreign keys including `workspace_id`:** database-enforced tenant matching, but
  clumsy in Prisma. The repository checks that the session belongs to the workspace instead.

## Consequences

- Page order is arrival order. Events from an offline queue that arrive late can briefly show an
  older page; the widget will flush its queue in order.
- Live sessions are found by `last_seen_at`, so a crashed server leaves no stuck "live" visitors:
  they age out after the presence timeout.
