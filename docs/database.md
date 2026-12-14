# Database

PostgreSQL is the source of truth. The schema is defined in `apps/api/prisma/schema.prisma`; each change is a migration under `apps/api/prisma/migrations`.

## Tables

| Table            | Purpose                                                                 |
| ---------------- | ----------------------------------------------------------------------- |
| `workspaces`     | One row per business that uses EngageFlow                               |
| `users`          | A person who can log in (`email` unique, `password_hash`, `name`)       |
| `memberships`    | Links a user to a workspace with a role: `OWNER`, `ADMIN` or `AGENT`    |
| `refresh_tokens` | Hashed refresh tokens; `family_id` groups the tokens of one login       |
| `rules`          | "When a visitor is on this page for this long, do this" (per workspace) |
| `interventions`  | One row each time a rule fired for a visit, and what the visitor did    |

More tables (events, rules, leads, conversations, messages) are added in later milestones, each with its own migration.

## Relationships and rules

- A user can belong to several workspaces; a workspace has several users. `memberships` is the link table.
- `(user_id, workspace_id)` is unique, so a user has exactly one role per workspace.
- Deleting a workspace or a user deletes their memberships (`ON DELETE CASCADE`). Deleting a membership never deletes the user.
- `refresh_tokens` stores only the SHA-256 hash of each token. A token is single-use (`used_at`), and a whole login can be cut off at once (`revoked_at` on every row of a `family_id`). Deleting a user deletes their tokens.
- `workspaces.public_key` is the identifier embedded in the tracking snippet. It is public and grants nothing.
- Ids made by the browser (`anonymous_id`, `client_session_id`, `client_event_id`) are **never primary keys**. Each is unique only together with `workspace_id`, so one workspace cannot collide with another. A repeated `(workspace_id, client_event_id)` is ignored, which makes retries safe.
- A session is live while `ended_at` is empty and `last_seen_at` is recent. Heartbeats only update `last_seen_at`; they are not stored as events.
- Emails are stored lower-cased by the application, so the unique constraint on `email` is effectively case-insensitive.

- A rule's `action` is stored as JSON and checked with `ruleActionSchema` (contracts) on every read and write, so new action types (lead form, chat) need no migration.
- `interventions` has a unique `(rule_id, session_id)`. This is what makes a rule fire at most once per visit, even when two checks run at the same moment. `shown_at`, `clicked_at` and `dismissed_at` stay empty until the widget reports back, and only the first report counts.
- Deleting a rule deletes its interventions (so its numbers are lost). Disable a rule instead to keep them.

## Conventions

- Primary keys are UUID v7 (time-ordered, which is friendlier to indexes than random v4).
- Timestamps are `timestamptz` (stored in UTC).
- Table and column names are `snake_case`; Prisma model fields are `camelCase` and mapped with `@map` and `@@map`.
- **Tenant isolation:** every business table (everything except `users` and `workspaces`) carries a `workspace_id`, and application queries are always scoped by it. See [architecture](architecture.md).

## Commands

Run from the repository root:

```bash
pnpm --filter @engageflow/api db:generate   # generate the Prisma client
pnpm --filter @engageflow/api db:migrate    # create and apply a development migration
pnpm --filter @engageflow/api db:deploy     # apply existing migrations (CI, production)
```

## Migration history

| Migration               | What it did                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `init`                  | Created `workspaces`, `users`, `memberships` and the `Role` enum                                      |
| `created_at_snake_case` | Renamed `createdAt` columns to `created_at` (a hand-written `RENAME COLUMN`, so no data is dropped)   |
| `refresh_tokens`        | Created `refresh_tokens` (token hash, family, expiry, used and revoked timestamps)                    |
| `tracking`              | Added `workspaces.public_key` (backfilled) and the `visitors`, `visitor_sessions` and `events` tables |
