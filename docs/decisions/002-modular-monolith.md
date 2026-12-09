# ADR 002: Modular monolith backend

**Status:** Accepted

## Context

The product has several domains (auth, visitors, rules, leads, chat, analytics) but one team and modest load.

## Decision

Run one API process with strict module boundaries (routes, service, repository, schemas per module).

## Alternatives considered

Microservices (operational overhead with no scaling requirement); NestJS (adds a framework to learn on top of the real-time work).

## Consequences

Simple deployment and transactions across modules. Scaling out later needs a Redis adapter for sockets and a durable queue for timers.
