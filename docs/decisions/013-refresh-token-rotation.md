# ADR 013: Opaque refresh tokens with rotation and reuse detection

## Status

Accepted

## Context

Access tokens last 15 minutes ([ADR 012](012-access-tokens.md)). People should not have to log in
again every 15 minutes, and we need a real logout that actually ends access.

## Decision

- A refresh token is 256 random bits (base64url), not a JWT. The database stores only its SHA-256 hash.
- It travels in an `httpOnly` cookie limited to `/auth`, so page scripts cannot read it.
  In production the cookie is `Secure; SameSite=None` (dashboard and API are on different sites);
  in development it is `SameSite=Lax`.
- **Rotation:** each refresh marks the token used and issues a new one in the same family.
- **Reuse detection:** a used or revoked token that shows up again was probably stolen, so the
  whole family is revoked. The "mark as used" update is conditional, so two simultaneous
  requests cannot both succeed.
- **Logout** revokes the family and clears the cookie.
- Tokens live 30 days. Each login starts a new family, so devices are independent.

## Alternatives considered

- **Refresh token as a JWT**: cannot be revoked without a database anyway.
- **Token in localStorage**: readable by any injected script.
- **Sliding sessions only (no refresh token)**: every request would need a session lookup.

## Consequences

- A refresh costs one or two database queries.
- Two browser tabs refreshing with the same token at the same moment can log the user out
  (the loser looks like a replay). A short grace window is the usual fix if this shows up.
- The cookie does not protect against CSRF by itself. `SameSite=None` allows cross-site sends,
  so when CORS is added (with the dashboard) `/auth/refresh` and `/auth/logout` will be locked
  to the dashboard's origin. Worst case today is a forced logout, not data theft, because the
  new access token is only readable by an allowed origin.
- Access tokens already issued keep working until they expire (at most 15 minutes) after logout.
