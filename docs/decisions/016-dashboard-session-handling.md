# ADR 016: Dashboard keeps the token in memory and shares one refresh request

## Status

Accepted

## Context

The dashboard needs to stay logged in across page reloads without exposing credentials to
scripts, and the API treats a refresh token that is used twice as stolen
([ADR 013](013-refresh-token-rotation.md)).

## Decision

- The access token lives only in Redux state (memory). It is never written to localStorage or
  sessionStorage, so an injected script cannot read it from storage.
- The refresh token stays in the httpOnly cookie. On every page load the app calls
  `POST /auth/refresh`. While that runs, route guards show "Checking your session…".
- All refreshes go through one function, `refreshSession`, which keeps a single in-flight
  request. Simultaneous callers (several failed API calls, or React StrictMode in development)
  wait for the same result instead of sending the cookie twice.
- Every API call first checks the token's `exp` and refreshes early. If the API still answers
  401, the call is retried once after a refresh. `/auth/*` calls are never retried.
- When the session ends (logout, or a failed refresh) the whole Redux state is reset, which
  also drops all cached API data.
- Forms validate with the same Zod schemas as the API (the contracts package), and API
  responses are parsed with them too.
- Role-based hiding in the UI (for example the team list) is a convenience only. The API
  enforces every permission.

## Alternatives considered

- **Token in localStorage:** survives reloads without a refresh call, but any XSS can read it.
- **Refresh only after a 401:** simpler, but costs a failed request every time.
- **A mutex library:** the single shared promise does the same job with no dependency.

## Consequences

- Every page load makes one refresh request before the app knows who you are.
- Two browser tabs can still race (each holds the same cookie). That is the known limitation
  from ADR 013; a short grace window on the server is the fix if it shows up.
