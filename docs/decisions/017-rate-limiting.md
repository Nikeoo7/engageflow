# ADR 017: Per-IP rate limits on the auth endpoints

## Status

Accepted

## Context

Login, register and refresh are public. Without limits, someone can guess passwords as fast as
the server answers, create accounts in bulk, or hammer the slow password hash to tie up memory
(each scrypt hash needs about 128 MB, see [ADR 011](011-scrypt-password-hashing.md)).

## Decision

Use `express-rate-limit` with an in-memory store, keyed by client IP:

| Endpoint              | Limit             | Counts               |
| --------------------- | ----------------- | -------------------- |
| `POST /auth/login`    | 10 per 15 minutes | failed attempts only |
| `POST /auth/register` | 5 per hour        | every attempt        |
| `POST /auth/refresh`  | 60 per 15 minutes | every attempt        |

Over the limit the API answers `429 RATE_LIMITED` in the shared error shape, with `Retry-After`.

`TRUST_PROXY` (number of reverse proxies, `0` locally, `1` on Render) is passed to Express's
`trust proxy` setting. Without it, every request behind a proxy looks like it comes from the
proxy and all users would share one limit.

## Alternatives considered

- **Per-account lockout:** stops attacks that rotate IPs, but lets anyone lock a victim out by
  failing logins on purpose. Better done later with a CAPTCHA or progressive delay.
- **Redis store:** needed only when several API instances run. One instance (our free host)
  can keep counters in memory.
- **A reverse-proxy or CDN limit:** good additional layer, but not available on every free host.

## Consequences

- Counters reset when the server restarts, and each instance counts separately.
- People behind one shared IP (an office) share the limits.
- An attacker with many IPs is slowed, not stopped.
- Limits are plain config (`DEFAULT_AUTH_RATE_LIMITS`), so tuning is a one-line change.
