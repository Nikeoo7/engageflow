# @engageflow/contracts

Zod schemas and inferred TypeScript types shared by every app, so the API and its clients cannot disagree about data shapes.

## Contents

| File              | Purpose                                                     |
| ----------------- | ----------------------------------------------------------- |
| `src/errors.ts`   | Error codes and the error shape used over REST and sockets  |
| `src/health.ts`   | `GET /health` response                                      |
| `src/realtime.ts` | `defineEvent` (typed socket event envelope) and `ackSchema` |

## Usage

```ts
import { healthResponseSchema, type HealthResponse } from '@engageflow/contracts';

const health: HealthResponse = healthResponseSchema.parse(await response.json());
```

## Design note

This is an _internal package_: `exports` points at the TypeScript source, so there is no build step and consumers compile it with their own toolchain. See [ADR 008](../../docs/decisions/008-internal-contracts-package.md).

## Scripts

```bash
pnpm --filter @engageflow/contracts test
pnpm --filter @engageflow/contracts typecheck
```
