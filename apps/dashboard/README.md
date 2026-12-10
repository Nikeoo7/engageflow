# @engageflow/dashboard

The web app that agents and admins use: log in, see your workspace, manage the team.

Built with Vite, React, TypeScript, Redux Toolkit (RTK Query) and CSS Modules.

```bash
pnpm --filter @engageflow/dashboard dev    # http://localhost:5173
pnpm --filter @engageflow/dashboard test
```

The API must be running (`pnpm dev` from the repository root starts both).
`VITE_API_URL` (default `http://localhost:4000`) points the app at the API, and the dashboard's
address must be listed in the API's `CORS_ORIGINS`.

## How login works in the browser

- The access token is kept **in memory only** (Redux), never in localStorage.
- On every page load the app calls `POST /auth/refresh`. The httpOnly cookie is still there, so
  a reload keeps you logged in.
- Before each API call the token's expiry is checked. A 401 triggers one refresh and one retry.
- All refreshes share one in-flight request (`src/api/session.ts`). Two simultaneous refreshes
  would look like token theft to the server and log the user out.
- When the session ends, the whole Redux state is reset so the next user never sees cached data.

See [ADR 016](../../docs/decisions/016-dashboard-session-handling.md).
