# ADR 004: PostgreSQL with Prisma

**Status:** Accepted

## Context

Relational data with strong relationships (workspaces, users, visitors, leads, conversations) and analytics queries.

## Decision

Use PostgreSQL as the source of truth and Prisma for schema, migrations and typed queries.

## Alternatives considered

Drizzle (lighter, closer to SQL); raw SQL (no type safety). Prisma was chosen for mature migrations and developer experience.

## Consequences

Typed queries and managed migrations. Complex analytics may need raw SQL escape hatches.
