# ADR 007: Development database setup

**Status:** Accepted

## Context

Integration tests need a real PostgreSQL. The maintainer does not use Docker Desktop, and a project that only runs with Docker is harder to clone and run.

## Decision

Document a native PostgreSQL install as the primary setup, with hosted free-tier PostgreSQL and Docker as alternatives. Use two databases (development and test) selected by `DATABASE_URL` and `TEST_DATABASE_URL`. CI uses a PostgreSQL service container.

## Alternatives considered

Docker-only (excludes contributors without Docker); SQLite for tests (behaves differently from PostgreSQL, so tests would not prove much); in-memory mocks (hide real query and constraint bugs).

## Consequences

Every contributor sets up PostgreSQL once. Tests exercise real constraints, such as the unique keys used for duplicate prevention.
