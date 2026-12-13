# ADR 022: Live visitors in the dashboard

## Status

Accepted

## Context

The dashboard must show who is on the website right now, update without refreshing, and never
miss or invent a visitor. It also has to help a new customer install the tracking script.

## Decision

- **Visitors live in Redux**, in a slice keyed by session id, not in RTK Query's cache. Live
  changes patch single rows, which a request/response cache is not designed for. RTK Query is still
  used to load the first list, so token refresh and retry on 401 are reused.
- **Open the socket first, then load the list, then apply changes.** Changes that arrive during the
  load are held in `LiveFeed` and applied in order afterwards. Loading the list first would miss
  anything that happened before the socket opened.
- **Every reconnect loads the list again**, because changes were missed while offline. The last
  list stays visible, labelled "Reconnecting…", instead of vanishing.
- **A fresh access token is sent on every connection attempt** (Socket.IO's `auth` callback), and an
  expired token is refreshed first through the shared single-flight refresh.
- **A refusal with an error code stops retrying** (it will not fix itself) and shows an error. A
  network failure has no code, so Socket.IO's automatic retries continue.
- **The workspace response now includes the public key.** It is public by design (it sits in page
  source), so every member may see it, and the install snippet can be filled in.
- The panel is split into a container (data) and a view (display) so the view is tested with plain props.

## Alternatives considered

- **Polling `GET /visitors/live`:** simple, but slow to update and wasteful.
- **Keeping visitors in RTK Query with `updateCachedData`:** works, but the socket would then have to
  live inside a query lifecycle, which makes reconnects harder to reason about.
- **Applying updates by comparing `lastSeenAt` instead of holding them back:** needs timestamps to
  be perfectly ordered, which they are not.

## Consequences

- The socket hook is covered by the server's tests and by its parts (feed, slice, view); the hook
  itself is checked by hand against the demo site, not by an automated browser test.
- Row ordering is by arrival time, so rows stay put while visitors browse.
- Where `engageflow.js` is hosted in production is still open; the snippet reads `VITE_WIDGET_URL`.
