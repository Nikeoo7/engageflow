# ADR 008: Contracts as an internal package without a build step

**Status:** Accepted

## Context

The API, dashboard, demo site and widget must share Zod schemas and types. They are all built from the same repository.

## Decision

`@engageflow/contracts` is a private workspace package whose `exports` points directly at `src/index.ts`. Consumers compile it with their own toolchain (Vite for front-end apps, a TypeScript runner for the API).

## Alternatives considered

Compile the package to `dist/` with `tsc` or a bundler (needs a watch process during development and a build order in CI); publish to a registry (unnecessary for a single repository).

## Consequences

No build step and instant type feedback across packages. The package cannot be published or consumed by plain Node without a TypeScript-aware runner, which is acceptable for this project.
