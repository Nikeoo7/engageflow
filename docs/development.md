# Local development

## Prerequisites

- Node.js 22 or newer (`.nvmrc` pins 24, the current LTS line)
- pnpm 10 (`corepack enable`, then `corepack prepare pnpm@latest --activate`)
- PostgreSQL 16 (see below)

## Database

The API needs two PostgreSQL databases: `engageflow` for development and `engageflow_test` for automated tests (tests delete data, so never point them at the development database).

Pick one option:

**A. Native install (recommended).** Install PostgreSQL 16 for your OS (macOS: Homebrew or Postgres.app; Windows: the EnterpriseDB installer; Linux: your package manager). Then create the role and databases:

```sql
CREATE ROLE engageflow WITH LOGIN PASSWORD 'engageflow' CREATEDB;
CREATE DATABASE engageflow OWNER engageflow;
CREATE DATABASE engageflow_test OWNER engageflow;
```

**B. Hosted free-tier PostgreSQL** (for example Neon or Supabase). Create two databases or branches and put their connection strings in `DATABASE_URL` and `TEST_DATABASE_URL`. Tests run slower over the network.

**C. Docker (optional).** `docker compose up -d` starts PostgreSQL 16 with the same credentials; create the `engageflow_test` database inside it.

## Setup

```bash
cp .env.example .env     # then edit if your credentials differ
# set JWT_ACCESS_SECRET to a real secret (32+ characters), for example:
#   openssl rand -base64 48
# TRUST_PROXY is 0 locally; set it to 1 when deploying behind a proxy such as Render
# CORS_ORIGINS must list the dashboard's address (default http://localhost:5173)
pnpm install
pnpm --filter @engageflow/api db:migrate   # creates the tables in your development database
```

Some packages (for example Prisma's engines) run install scripts, which pnpm blocks until you approve them with `pnpm approve-builds`. The approved list is stored in `pnpm-workspace.yaml`.

## Running the apps

```bash
pnpm dev    # starts the API (http://localhost:4000) and the dashboard (http://localhost:5173)
```

Open http://localhost:5173, create an account and you land on the dashboard. The dashboard's
address must be in the API's `CORS_ORIGINS` (the default already is). See
[apps/dashboard/README.md](../apps/dashboard/README.md).

## Checks

`pnpm test` needs the `engageflow_test` database from the Database section: API tests apply migrations to it and delete its data. See [testing](testing.md).

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm format:check
```

Apps and their scripts are added in later milestones; each workspace package defines its own `dev`, `build`, `typecheck` and `test` scripts.

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs the same four checks on every push to `main` and on every pull request: format check, lint, type check and tests. A change is only ready to merge when CI is green. The pnpm version comes from the `packageManager` field in `package.json`, and the Node version from `.nvmrc`.
