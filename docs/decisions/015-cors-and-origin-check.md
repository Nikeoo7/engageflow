# ADR 015: CORS allowlist, origin check and helmet

## Status

Accepted

## Context

The dashboard runs on a different origin from the API (`localhost:5173` vs `localhost:4000`
locally, Netlify vs Render in production). Browsers block such calls unless the API opts in.
The refresh cookie is `SameSite=None` in production, so other sites could also make a user's
browser send it to us.

## Decision

- **CORS** uses an explicit allowlist from `CORS_ORIGINS` (comma-separated, validated as exact
  origins) with `credentials: true`. There is no wildcard, which browsers forbid together with cookies anyway.
- **Origin check:** every non-GET request under `/auth` is rejected with 403 if it carries an
  `Origin` header that is not on the allowlist. A request with no `Origin` is not a browser
  cross-site attack (curl, tests, server-to-server) and is allowed. This is the CSRF defence
  for login, register, refresh and logout.
- **helmet** adds standard security headers with its defaults.

## Alternatives considered

- **CSRF tokens:** stronger in some setups but add a token round trip. The Origin check is
  enough because the cookie only works on `/auth` and browsers cannot forge `Origin`.
- **`SameSite=Strict` cookies:** impossible while the dashboard and API are different sites.
- **Hosting both on one domain:** simpler, but not possible on separate free hosts.

## Consequences

- Every new dashboard origin (a preview deploy, a custom domain) must be added to `CORS_ORIGINS`.
- Cookie-less endpoints under `/workspaces` rely on CORS and the bearer token, not the origin check.
