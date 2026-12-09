# ADR 006: Rules evaluated on the server

**Status:** Accepted

## Context

Intervention rules decide when a visitor sees a popup; the client is untrusted and rules must be consistent.

## Decision

Evaluate triggers and conditions in the API. Time-based triggers use per-session server timers.

## Alternatives considered

Client-side evaluation (easy to bypass, inconsistent across devices).

## Consequences

One source of truth and testable logic. Timers are in memory and are lost on restart, which is a documented limitation.
