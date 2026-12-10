# Testing

## Layers

| Layer    | Tool                       | What it proves                                        | Where                        |
| -------- | -------------------------- | ----------------------------------------------------- | ---------------------------- |
| Unit     | Vitest                     | Pure logic and schemas behave correctly               | `*.test.ts` next to the code |
| HTTP     | Vitest + Supertest         | Routes return the right status and shared error shape | `apps/api/src/**/*.test.ts`  |
| Database | Vitest + a real PostgreSQL | Constraints, relations and cascades work as designed  | `*.integration.test.ts`      |

Component tests (Testing Library) and end-to-end tests (Playwright) arrive with the front-end apps.

## Database tests

Database tests run against a real PostgreSQL, not mocks, because mocks hide constraint and query bugs.

- They use `TEST_DATABASE_URL`, which must point at a database whose name ends in `_test`. A guard in `src/test/test-database.ts` refuses to run otherwise, because tests delete all rows.
- Before the run, `src/test/global-setup.ts` applies all migrations to the test database.
- `resetDatabase()` empties every table before each test, so tests never depend on each other.
- Test files run one after another (`fileParallelism: false`), because they share one database.

## Run

```bash
pnpm test                                  # everything
pnpm --filter @engageflow/api test         # API only
```

CI runs the same commands against a PostgreSQL service container.
