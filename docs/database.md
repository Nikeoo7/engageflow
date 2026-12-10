# Database

PostgreSQL is the source of truth. The schema is defined in `apps/api/prisma/schema.prisma`; each change is a migration under `apps/api/prisma/migrations`.

## Tables

| Table            | Purpose                                                              |
| ---------------- | -------------------------------------------------------------------- |
| `workspaces`     | One row per business that uses EngageFlow                            |
| `users`          | A person who can log in (`email` unique, `password_hash`, `name`)    |
| `memberships`    | Links a user to a workspace with a role: `OWNER`, `ADMIN` or `AGENT` |
| `refresh_tokens` | Hashed refresh tokens; `family_id` groups the tokens of one login    |

More tables (events, rules, leads, conversations, messages) are added in later milestones, each with its own migration.

## Relationships and rules

- A user can belong to several workspaces; a workspace has several users. `memberships` is the link table.
- `(user_id, workspace_id)` is unique, so a user has exactly one role per workspace.
- Deleting a workspace or a user deletes their memberships (`ON DELETE CASCADE`). Deleting a membership never deletes the user.
- `refresh_tokens` stores only the SHA-256 hash of each token. A token is single-use (`used_at`), and a whole login can be cut off at once (`revoked_at` on every row of a `family_id`). Deleting a user deletes their tokens.
- Emails are stored lower-cased by the application, so the unique constraint on `email` is effectively case-insensitive.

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

| Migration               | What it did                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `init`                  | Created `workspaces`, `users`, `memberships` and the `Role` enum                                    |
| `created_at_snake_case` | Renamed `createdAt` columns to `created_at` (a hand-written `RENAME COLUMN`, so no data is dropped) |
| `refresh_tokens`        | Created `refresh_tokens` (token hash, family, expiry, used and revoked timestamps)                  |
