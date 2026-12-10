# ADR 014: Workspace in the URL, membership checked in middleware

## Status

Accepted

## Context

One database serves many businesses. A logged-in user must only reach data of workspaces they
belong to, and some actions need a higher role than others.

## Decision

- Workspace routes live under `/workspaces/:workspaceId/...`. The id in the URL is the only way
  to choose a workspace; it is never read from a request body.
- A middleware looks up the caller's membership (`userId` + `workspaceId`) in the database on
  every request and puts `{ workspaceId, role }` on `req.workspace`. Handlers and repositories
  use that `workspaceId` for every query, which is how tenant isolation is enforced.
- Roles are ordered (`AGENT` < `ADMIN` < `OWNER`). `requireRole('ADMIN')` means "ADMIN or above".
- A non-member receives the same `404` as a workspace that does not exist. A member with too low
  a role receives `403`.
- Roles are not stored in the access token, so changes apply on the next request.

## Alternatives considered

- **Workspace id in a header or the token:** easier to forget, and a token holds one workspace at most.
- **Roles inside the JWT:** stale for up to 15 minutes after a change.
- **403 for non-members:** confirms that the workspace exists to outsiders.

## Consequences

- One extra indexed query per workspace request (the membership lookup).
- New feature modules (leads, rules, chat) mount under the same router and inherit the checks.
- Forgetting to scope a query by `workspaceId` is still possible. Each module's tests must
  include a "cannot see another workspace's data" case.
