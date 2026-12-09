# ADR 010: Pin Prisma to 7.x

**Status:** Accepted

## Context

Prisma's documentation now describes Prisma 8 as a release candidate with a different workflow (a "contract" instead of `schema.prisma`, and separate migration planning commands). Prisma 7 is the stable previous major. An unpinned `pnpm add prisma` risks installing a different major than the one we wrote the code for.

## Decision

Use Prisma 7: `prisma@7`, `@prisma/client@7` and `@prisma/adapter-pg@7`. The client is generated into `apps/api/generated/prisma` (git-ignored) and connects through the `pg` driver adapter.

## Alternatives considered

Prisma 8 release candidate (unstable, different workflow, less documentation); Drizzle (see ADR 004).

## Consequences

Stable, documented workflow. Revisit the major version once Prisma 8 is generally available and its migration guide is mature.
