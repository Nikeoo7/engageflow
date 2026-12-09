# EngageFlow

A real-time customer engagement and lead conversion platform, built as a learning and portfolio project to explore real-time architecture with React, TypeScript, Node and PostgreSQL.

> **Status:** Milestone 1 (project foundation) in progress. No application features exist yet, and this README describes only what is implemented.

## What it will do

- Show a business dashboard with live visitors and their activity
- Run server-side intervention rules (for example, invite a visitor to book a demo after 30 seconds on the pricing page)
- Capture leads and manage their status
- Let visitors chat with live agents over WebSockets
- Report analytics derived from persisted data

## Planned structure

Three front-end apps (dashboard, demo website, embeddable widget) talk to one modular-monolith API. See [docs/architecture.md](docs/architecture.md).

## Development

See [docs/development.md](docs/development.md).

## License

MIT
