# ADR 023: Idle detection and reliable delivery in the widget

## Status

Accepted

## Context

Visitors close laptops, lose Wi-Fi, switch tabs and walk away. The dashboard should show who is
really present, and the data that matters (page views, clicks) should not silently disappear
when a message is lost.

## Decision

- **Idle = no activity for 30 seconds, or a hidden tab.** The activity listeners only store a
  timestamp, so they cost almost nothing. The state travels in the heartbeat.
- **Coming back from idle is reported immediately.** Going idle can wait for the heartbeat, but a
  visitor who is typing but shown as idle looks like a bug.
- **An outbox for page views and clicks.** A message is removed only after the server's ack. Sending
  is sequential, so order is kept, and a failure stops the queue and retries on the next heartbeat
  tick. This works because the server stores each event once per id (ADR 019), so a resend after a
  lost ack cannot create a duplicate.
- **Heartbeats are not queued** and are only sent while connected.
- **"Not found" means reconnect.** The handshake reopens the visit. A cap of three tries per message
  prevents an endless loop.
- **The widget sends only while connected**, instead of relying on Socket.IO's own send buffer, so
  there is one place that decides what is pending.
- **Bounded memory:** the outbox keeps the newest 100 messages.

## Alternatives considered

- **Letting Socket.IO buffer everything:** it also buffers heartbeats, which would arrive in a
  burst after a reconnect, and gives no way to cap or drop messages.
- **Saving the outbox in localStorage so it survives a closed page:** more complete, but it can
  replay old events in a new session and adds privacy questions. Not needed yet.
- **`navigator.sendBeacon` on page close:** needs an HTTP endpoint for events as well as the socket.

## Consequences

- Events still queued when the page closes are lost. For presence and "what page are they on" this
  is acceptable. Measuring complete journeys would need a beacon endpoint.
- Tab-switch detection depends on the browser's visibility events.
- The timing rules (the outbox, the retry limit, idle) are tested without a browser. Real browser
  behaviour is checked by hand with the demo site.
