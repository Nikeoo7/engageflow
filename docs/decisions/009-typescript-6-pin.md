# ADR 009: Pin TypeScript to 6.x

**Status:** Accepted

## Context

`pnpm add typescript` installs the newest major, TypeScript 7.0. `typescript-eslint` does not support TypeScript 7.0 yet, and ESLint fails on startup with "typescript-eslint does not support TS 7.0".

## Decision

Pin TypeScript to the 6.x line (`typescript@6`) in the workspace root until `typescript-eslint` supports TypeScript 7.

## Alternatives considered

Run TypeScript 7 for type checking and TypeScript 6 for linting side by side (two compilers to keep in sync); drop type-aware linting (loses useful checks).

## Consequences

Linting and type checking use the same compiler version. Revisit when `typescript-eslint` announces TypeScript 7 support.
