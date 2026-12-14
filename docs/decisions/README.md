# Architecture decision records

Short records of why a technical choice was made, what was rejected, and what it costs.

| ADR                                              | Decision                           |
| ------------------------------------------------ | ---------------------------------- |
| [001](001-monorepo.md)                           | pnpm workspaces monorepo           |
| [002](002-modular-monolith.md)                   | Modular monolith backend           |
| [003](003-socketio.md)                           | Socket.IO for real-time            |
| [004](004-prisma.md)                             | PostgreSQL with Prisma             |
| [005](005-rtk-query.md)                          | Redux Toolkit and RTK Query        |
| [006](006-server-side-rules.md)                  | Rules evaluated on the server      |
| [007](007-dev-database.md)                       | Development database setup         |
| [008](008-internal-contracts-package.md)         | Contracts as an internal package   |
| [009](009-typescript-6-pin.md)                   | Pin TypeScript to 6.x              |
| [010](010-prisma-7.md)                           | Pin Prisma to 7.x                  |
| [011](011-scrypt-password-hashing.md)            | Hash passwords with scrypt         |
| [012](012-access-tokens.md)                      | Short-lived HS256 access tokens    |
| [013](013-refresh-token-rotation.md)             | Refresh tokens with rotation       |
| [014](014-workspace-scoping-and-roles.md)        | Workspace scoping and roles        |
| [015](015-cors-and-origin-check.md)              | CORS allowlist and origin check    |
| [016](016-dashboard-session-handling.md)         | Dashboard session handling         |
| [017](017-rate-limiting.md)                      | Per-IP rate limits on auth         |
| [018](018-tracking-data-model.md)                | Tracking data model                |
| [019](019-socketio-server-setup.md)              | Socket.IO server setup             |
| [020](020-agent-namespace-and-live-snapshot.md)  | Agent namespace and live snapshot  |
| [021](021-widget-design.md)                      | Widget as one lightweight script   |
| [022](022-dashboard-live-visitors.md)            | Live visitors in the dashboard     |
| [023](023-widget-reliability-and-idle.md)        | Widget idle and reliable delivery  |
| [024](024-rules-and-interventions-data-model.md) | Rules and interventions data model |
| [025](025-rules-api.md)                          | Rules API                          |
| [026](026-rule-engine.md)                        | Rule engine design                 |
