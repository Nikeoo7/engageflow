# Tracking widget

The widget is one script file a customer adds to their website. It tells EngageFlow who is on the
site, which page they are on, and what they click. It lives in `apps/widget`.

## Installing it on a site

```html
<script
  async
  src="https://YOUR-HOST/engageflow.js"
  data-key="ef_0123456789abcdef0123456789abcdef"
  data-api="https://YOUR-API"
></script>
```

- `data-key` is the workspace's public key. It is safe to publish: it only identifies the workspace.
- `src` is wherever `engageflow.js` is hosted. Locally the demo site serves it; where it lives
  in production is decided at deployment (milestone 8).
- `data-api` is where the EngageFlow API runs.
- Without a valid key and address the widget prints one warning in the console and does nothing.

## What it sends

| When                                                  | Message                                      |
| ----------------------------------------------------- | -------------------------------------------- |
| The page loads                                        | `page_view` with the path                    |
| The address changes without a reload                  | `page_view` (single-page apps, back/forward) |
| The visitor clicks a link or a button                 | `click` with the tag and short label         |
| Every 15 seconds, and when the tab is shown or hidden | `heartbeat` with `idle` true or false        |

The protocol is in [real-time protocol](realtime.md).

## What it never sends

- The query string or the `#` part of the address (they can hold tokens or personal data).
- Anything typed into a form. Input fields are not tracked at all. A submit button is described by
  its own caption.
- IP addresses. (The server does not store them either.)

Site owners can control labels in their own HTML:

- `data-ef-label="Header: Pricing"` on a link or button sets the label.
- `data-ef-ignore` on an element (or a parent) stops its clicks being reported.

## Identity

- `ef_anonymous_id` in `localStorage`: the same browser is the same visitor.
- `ef_session_id` in `sessionStorage`: one per tab. Reloading the tab continues the same visit.
- If the browser blocks storage, the ids last until the page closes. The widget never throws into
  the customer's page.

## How the code is split

| File            | Job                                                         | Tested how                |
| --------------- | ----------------------------------------------------------- | ------------------------- |
| `identity.ts`   | ids, storage, handshake                                     | plain objects             |
| `click.ts`      | turns an element into a tag and a label                     | plain objects             |
| `tracker.ts`    | builds messages, heartbeat timer, ignores repeat page views | fake socket + fake timers |
| `navigation.ts` | watches `pushState` and back/forward                        | in the browser            |
| `index.ts`      | reads the script tag, opens the socket, connects the pieces | in the browser            |

Only `index.ts` and `navigation.ts` touch the page, so everything else runs in plain Node tests.
Tests also check that every message the tracker builds passes the server's schema from
`@engageflow/contracts`.

## Trying it locally

1. Find your workspace's public key:
   `psql "$DATABASE_URL" -c "select name, public_key from workspaces"`
2. Put it in `.env` as `VITE_DEMO_PUBLIC_KEY=ef_...` (and check `VITE_DEMO_API_URL`).
3. Build the widget once: `pnpm --filter @engageflow/widget build`.
4. Run everything: `pnpm dev`, then open http://localhost:5174.

The dashboard's Live visitors panel shows this snippet with your key already filled in
(set `VITE_WIDGET_URL` to match where the script is hosted).

## Idle

A visitor is idle after 30 seconds without a mouse move, key press, scroll or touch, or as soon as
their tab is hidden. The heartbeat carries the state. When an idle visitor does something, the
widget tells the server at once instead of waiting for the next heartbeat.

## Reliable delivery

- Page views and clicks wait in an **outbox** until the server acknowledges them. They are sent in
  order and only while connected, and sent again after a timeout or a lost connection (the retry
  runs on the heartbeat timer). The server ignores repeats of the same event id.
- Heartbeats are **not** queued. An old "still here" means nothing, so they are skipped while offline.
- If the server answers "not found" (the visit ended, for example in the short moment around a
  reconnect), the widget reconnects, which reopens the visit, then sends again. After three tries for
  the same message it gives up on that message.
- The outbox keeps the newest 100 messages. Events the server rejects as invalid are dropped.

## Known limits

- Events still in the outbox when the visitor closes the page are lost. A socket cannot send during
  page unload the way `sendBeacon` can.
- Idle changes appear within one heartbeat (up to 15 seconds), except coming back from idle, which
  is immediate.
- The widget does not ask visitors for consent. A site in a region that requires consent should
  load the script only after its own cookie banner is accepted.
