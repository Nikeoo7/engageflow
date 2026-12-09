# ADR 005: Redux Toolkit and RTK Query

**Status:** Accepted

## Context

The dashboard needs server cache, live updates from sockets and some client state.

## Decision

Use Redux Toolkit with RTK Query. Socket events update or invalidate the query cache.

## Alternatives considered

TanStack Query with Zustand (also good, but adds new tools instead of extending known ones).

## Consequences

Builds on existing Redux knowledge. The cost is more boilerplate than lighter alternatives.
