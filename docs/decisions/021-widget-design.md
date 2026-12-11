# ADR 021: Widget as one dependency-light script

## Status

Accepted

## Context

The widget runs on other people's websites. It must be easy to install, small, safe for visitors'
privacy, and unable to break the host page.

## Decision

- **One classic script file** (Vite library build, IIFE format), configured with `data-` attributes.
  No build step or framework is needed on the customer's side.
- **Only runtime dependency: `socket.io-client`.** The widget imports types from the contracts
  package but not its code, so zod is not bundled. A test checks the heartbeat constant and that
  every message passes the server's schemas, so the two copies cannot drift apart silently.
- **Logic is separate from the browser.** The tracker, click description and identity code take plain
  inputs, so they are tested in Node without a DOM library. Only two small files touch the page.
- **Privacy by construction:** path only (no query or hash), no form fields, short labels, and
  `data-ef-ignore` / `data-ef-label` for site owners.
- **Failure is silent:** blocked storage, a refused connection or a missing key never throws into the
  host page.
- **Clicks use a capturing listener** so they are seen even if the site stops the event bubbling.

## Alternatives considered

- **A package installed with npm:** fine for apps with a build step, not for an ordinary website.
- **Sending events with `fetch` or `sendBeacon` instead of a socket:** simpler, but there would be
  no live presence and no acknowledgement protocol.
- **A DOM test library (jsdom) for the widget:** heavier; the split above makes it unnecessary.

## Consequences

- The bundle includes the Socket.IO client (a few tens of KB gzipped). Acceptable for now; it can be
  measured and trimmed later.
- Wrapping `history.pushState` is the standard way to see single-page navigation, but another script
  that wraps it too may interact. The widget always calls the original function first.
- Browser behaviour (clicks, navigation) is checked by hand with the demo site, not by automated tests.
