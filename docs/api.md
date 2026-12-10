# API reference

Base URL in development: `http://localhost:4000`. Errors always use the shared shape
`{ "error": { "code", "message", "details?" } }` (see `packages/contracts`).

## Health

`GET /health` returns `{ "status": "ok", "time": "<ISO date>" }`.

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

Access tokens last 15 minutes. Refresh and logout arrive in task 2.3b.
