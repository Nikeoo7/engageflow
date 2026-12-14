# Architecture

EngageFlow is a **modular monolith** in a **pnpm monorepo**: one API process, three front-end apps and shared packages.

## Components

| Component | Path                 | Role                                                          |
| --------- | -------------------- | ------------------------------------------------------------- |
| API       | `apps/api`           | REST endpoints, Socket.IO server, rules engine, Prisma access |
| Dashboard | `apps/dashboard`     | Agent and admin UI                                            |
| Demo site | `apps/demo-site`     | Fake business website that generates visitor behaviour        |
| Widget    | `apps/widget`        | Embeddable visitor-facing script (Shadow DOM)                 |
| Contracts | `packages/contracts` | Zod schemas and event types shared by all apps                |

Only components that exist in the repository are listed under a path; the rest are added in later milestones.

## Principles

1. **PostgreSQL is the source of truth.** WebSockets push changes; they never hold state that matters.
2. **The backend decides.** Intervention rules are evaluated on the server, never in React.
3. **Contracts are shared.** The API, dashboard and widget import the same Zod schemas, so a contract change breaks the build instead of production.
4. **Tenant isolation lives in one place.** Every table carries `workspaceId`, and only repository classes touch Prisma, always scoped by workspace.

## Real-time

Socket.IO shares the API's HTTP server. The widget connects to the `/visitor` namespace and the
dashboard will use `/agent`. A gateway translates Socket.IO messages, a service holds the rules,
and a repository talks to PostgreSQL. See [real-time protocol](realtime.md).

## Widget and demo site

`apps/widget` builds the script customers embed. `apps/demo-site` is a made-up shop that embeds
it so tracking can be tried locally. See [tracking widget](widget.md).

## Live visitors in the dashboard

The dashboard opens the `/agent` socket, loads a REST snapshot, then applies live changes to a
Redux slice. See [ADR 022](decisions/022-dashboard-live-visitors.md).

## Rule engine

After a visitor opens a page and on every heartbeat, the tracking service calls the rule engine, which
decides whether a rule should fire. See [rule engine](rule-engine.md).

## Backend module layout

Each module under `apps/api/src/modules/<name>` has `routes`, `service`, `repository` and `schemas`. Modules call each other through services, never through another module's repository.

## Known limitations (by design)

- Time-based rules use in-memory server timers; they are lost on restart.
- Single process only. Scaling out would need a Socket.IO Redis adapter and a durable job queue.
