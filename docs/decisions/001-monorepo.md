# ADR 001: pnpm workspaces monorepo

**Status:** Accepted

## Context

Three front-end apps and an API share types and validation schemas.

## Decision

Use one repository with pnpm workspaces (`apps/*`, `packages/*`) and a shared `contracts` package.

## Alternatives considered

Separate repositories (shared types would need publishing); Turborepo or Nx (extra tooling with no current need).

## Consequences

One install, one CI pipeline and atomic cross-package changes. The cost is a larger repository and workspace-aware tooling config.
