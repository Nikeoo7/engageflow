# ADR 025: Rules API

## Status

Accepted

## Context

Business owners create, edit, switch off and delete rules from the dashboard. The API must keep
workspaces apart and decide who may change what.

## Decision

- **Nested under the workspace** (`/workspaces/:workspaceId/rules`) and mounted inside the workspace
  router, so every call has already passed the login check and the membership lookup (ADR 014).
- **Everyone reads, ADMIN and OWNER write.** An agent needs to see which rules exist (for example
  to understand why a popup appeared) but should not change how the business talks to visitors.
- **`PATCH` for edits, with a separate update schema.** The create schema enables rules by default.
  If edits used the same schema, changing only a name would switch a disabled rule back on. The
  update schema is built from the fields without that default, and a test checks it.
- **A changed `action` replaces the old one.** Merging nested objects invites surprises, such as a
  button that can never be removed.
- **Not found and not yours look the same** (`404`), including a malformed id, so ids of other
  workspaces cannot be probed. The repository also scopes every query by workspace.
- **A cap of 20 rules per workspace**, answered with `409 CONFLICT`. The check and the insert are
  not atomic, so two simultaneous creates could reach 21. Only admins can create rules, so this is
  accepted instead of adding locks.
- **The services return plain data and the router checks it again** with the response schema, so a
  change in the stored data shows up as a server error and not as a broken dashboard.

## Alternatives considered

- **`PUT` with the full rule:** simpler on the server, but a toggle in the dashboard would have to send
  everything and could overwrite someone else's edit.
- **A separate "enable" and "disable" endpoint:** clearer verbs, but one more route to keep consistent.
- **A database-level cap** (trigger or advisory lock): exact, but heavy for this risk.

## Consequences

- The dashboard can toggle a rule with `{ "enabled": false }` alone.
- Rule changes do not yet notify anything. The engine reads rules from the database, so a change
  takes effect on the next check (task 4.3 may add a short cache, which would delay this slightly).
