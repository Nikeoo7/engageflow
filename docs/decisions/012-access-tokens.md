# ADR 012: Short-lived HS256 access tokens with `jose`

## Status

Accepted

## Context

The API needs to know who is calling. The dashboard and the later real-time connection both need a
credential that is cheap to check on every request.

## Decision

- Access tokens are JWTs signed with HS256 using `JWT_ACCESS_SECRET` (at least 32 characters),
  verified with the `jose` library.
- They expire after 15 minutes and carry only the user id (`sub`), plus issuer and audience.
- Roles are not in the token. They are read per workspace from the database, so a role change
  or removed membership applies immediately.
- Refresh tokens (task 2.3b) will be opaque random values stored hashed in the database, which
  allows logout and reuse detection. They need no JWT secret.

## Alternatives considered

- **Server-side sessions only**: simple and revocable, but every request hits the database and
  it fits the later Socket.IO handshake less naturally.
- **Long-lived JWTs**: cannot be revoked, so rejected.
- **RS256**: only useful when other services must verify tokens without the secret. This is a single API.

## Consequences

- A stolen access token works until it expires (at most 15 minutes).
- One shared secret: rotating it logs everyone out.
