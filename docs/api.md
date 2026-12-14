# API reference

Base URL in development: `http://localhost:4000`. Errors always use the shared shape
`{ "error": { "code", "message", "details?" } }` (see `packages/contracts`).

## Health

`GET /health` returns `{ "status": "ok", "time": "<ISO date>" }`.

## Browser access

Browsers may call the API only from origins listed in `CORS_ORIGINS`. Cookies are allowed
(`credentials: true`). A POST under `/auth` from any other origin returns `403 FORBIDDEN`.
Requests without an `Origin` header, such as curl, are not affected.

## Rate limits

Per client IP. Over the limit the API returns `429 RATE_LIMITED` with a `Retry-After` header.

| Endpoint              | Limit             | Counts               |
| --------------------- | ----------------- | -------------------- |
| `POST /auth/login`    | 10 per 15 minutes | failed attempts only |
| `POST /auth/register` | 5 per hour        | every attempt        |
| `POST /auth/refresh`  | 60 per 15 minutes | every attempt        |

## Auth

Auth responses send `Cache-Control: no-store`. Send the access token as
`Authorization: Bearer <accessToken>`.

### `POST /auth/register`

Creates a user, a workspace and an OWNER membership in one step.

```json
{
  "name": "Asha",
  "email": "asha@example.com",
  "password": "at least 12 characters",
  "workspaceName": "Acme"
}
```

- `201` returns `{ user, memberships, accessToken }`.
- `400 VALIDATION_ERROR` for bad input (password under 12 or over 128 characters, invalid email).
- `409 CONFLICT` if the email is already registered (compared case-insensitively).

### `POST /auth/login`

Body: `{ "email", "password" }`.

- `200` returns `{ user, memberships, accessToken }`.
- `401 UNAUTHENTICATED` with the same message for a wrong password and an unknown email.

### `GET /auth/me`

Requires a bearer token. Returns `{ user, memberships }`.

- `401 UNAUTHENTICATED` for a missing, invalid or expired token, or a deleted user.

### `POST /auth/refresh`

No body. Reads the `refresh_token` cookie, which the browser sends automatically.

- `200` returns `{ user, memberships, accessToken }` and sets a new refresh cookie. The old
  refresh token stops working (rotation).
- `401 UNAUTHENTICATED` if the cookie is missing, unknown, expired or already used. Using a
  token twice revokes every token from that login, and the cookie is cleared.

### `POST /auth/logout`

Revokes the login the cookie belongs to and clears the cookie. Always returns `204`, even if
nobody was logged in.

## Workspaces

Everything under `/workspaces/:workspaceId` needs a bearer token **and** membership of that
workspace. Roles rank `OWNER` > `ADMIN` > `AGENT`, and the role is read from the database on
every request, so a promotion or removal applies immediately.

| Situation                                           | Response          |
| --------------------------------------------------- | ----------------- |
| No or invalid access token                          | `401`             |
| Not a member, workspace missing or id is not a UUID | `404` (identical) |
| Member, but the role is too low for this endpoint   | `403`             |

### `GET /workspaces/:workspaceId`

Any member. Returns `{ id, name, publicKey, role, createdAt }`, where `role` is the caller's own role and `publicKey` is the key for the tracking widget (public by design).

### `GET /workspaces/:workspaceId/members`

`ADMIN` or `OWNER`. Returns `{ members: [{ userId, name, email, role }] }`.

## Tokens at a glance

|               | Access token                   | Refresh token                    |
| ------------- | ------------------------------ | -------------------------------- |
| Lifetime      | 15 minutes                     | 30 days                          |
| Format        | JWT (HS256)                    | 256 random bits, base64url       |
| Sent as       | `Authorization: Bearer` header | `refresh_token` httpOnly cookie  |
| Stored by API | no                             | SHA-256 hash in `refresh_tokens` |
| Revocable     | no (expires on its own)        | yes (per login, via family id)   |

The cookie is limited to `/auth`. In production it is `Secure; SameSite=None` because the
dashboard and API are on different sites. In development it is `SameSite=Lax`.

## GET /workspaces/:workspaceId/visitors/live

Any member. Returns `{ visitors: LiveVisitor[] }`: visits that have not ended and were seen in the
last 45 seconds, newest activity first (at most 200). Live changes arrive over the `/agent` socket,
see [real-time protocol](realtime.md).

## Rules

All under `/workspaces/:workspaceId/rules`. Everyone in the workspace may read; only `ADMIN` and
`OWNER` may change. A rule is checked against live visitors by the server (see ADR 024).

| Method and path         | Who          | What it does                                             |
| ----------------------- | ------------ | -------------------------------------------------------- |
| `GET /rules`            | any member   | `{ rules: Rule[] }`, oldest first                        |
| `POST /rules`           | ADMIN, OWNER | creates a rule (`201` with the rule). Enabled by default |
| `PATCH /rules/:ruleId`  | ADMIN, OWNER | changes the fields sent (at least one). `200` with rule  |
| `DELETE /rules/:ruleId` | ADMIN, OWNER | deletes the rule and its history (`204`)                 |

- A rule is `{ name, enabled, pathMatch: EXACT | PREFIX, path, minSecondsOnPage (0-3600), action }`.
  The only action so far is `show_message`: `title` (80), `body` (300) and an optional `button`
  with a `label` and an `http` or `https` `url`.
- `PATCH` changes only what is sent. A new `action` replaces the old one completely.
- Errors: `400 VALIDATION_ERROR` for a bad body, `403 FORBIDDEN` for an AGENT writing, `404` for a rule
  that does not exist, is in another workspace, or has a malformed id, and `409 CONFLICT` when the
  workspace already has 20 rules.
