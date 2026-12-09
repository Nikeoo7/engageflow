# @engageflow/api

The EngageFlow backend: REST endpoints, the real-time server and the rules engine, as one modular monolith (see [architecture](../../docs/architecture.md)).

## Layout

| Path                   | Purpose                                                         |
| ---------------------- | --------------------------------------------------------------- |
| `src/server.ts`        | Entry point: loads config, starts listening, shuts down cleanly |
| `src/app.ts`           | `createApp()` builds the Express app without starting it        |
| `src/config/env.ts`    | Validates environment variables once at startup                 |
| `src/shared/errors.ts` | `AppError`: an error the client may see                         |
| `src/shared/http/`     | Error handler, request logger                                   |
| `src/modules/<name>/`  | One folder per feature module (only `health` so far)            |

## Run

```bash
pnpm --filter @engageflow/api dev     # starts on PORT (default 4000)
curl http://localhost:4000/health
```

## Test

```bash
pnpm --filter @engageflow/api test
```
