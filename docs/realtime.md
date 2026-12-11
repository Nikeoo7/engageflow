# Real-time protocol

Socket.IO runs on the same HTTP server and port as the REST API. Two namespaces are planned:

| Namespace  | Who connects                  | How it authenticates                        | Status           |
| ---------- | ----------------------------- | ------------------------------------------- | ---------------- |
| `/visitor` | the widget on a customer site | the workspace's public key in the handshake | built (task 3.2) |
| `/agent`   | the dashboard                 | the user's access token in the handshake    | next (task 3.3)  |

PostgreSQL is the source of truth. Sockets announce changes quickly; they never hold state that matters.

## `/visitor`

### Connecting

```ts
io(`${API_URL}/visitor`, {
  auth: {
    publicKey: 'ef_…', // the workspace's public key
    anonymousId: '<uuid>', // kept in localStorage: same browser, same visitor
    sessionId: '<uuid>', // kept in sessionStorage: one per tab visit
    referrer: document.referrer, // optional
  },
});
```

A refused connection arrives as `connect_error`. `error.message` explains it and `error.data.code`
is `VALIDATION_ERROR` (bad handshake), `UNAUTHENTICATED` (unknown key), `CONFLICT` (that session id
belongs to another visitor) or `INTERNAL_ERROR`.

Reconnecting with the same `sessionId` resumes the same visit.

### Sending events

One socket event name, `event`, with the shared envelope and an acknowledgement callback:

```ts
socket.emit(
  'event',
  { id: '<uuid>', type: 'page_view', sentAt: '<ISO time>', payload: { path: '/pricing' } },
  (ack) => {
    /* { ok: true } or { ok: false, error: { code, message } } */
  },
);
```

| `type`      | `payload`                          | Effect                                           |
| ----------- | ---------------------------------- | ------------------------------------------------ |
| `page_view` | `{ path }`                         | saved; the visitor's current page changes        |
| `click`     | `{ path, tag, label? }`            | saved                                            |
| `heartbeat` | `{ idle }` (send every 15 seconds) | updates "last seen" and idle; not saved as event |

- **Retries are safe.** Resend the same `id` until you get an ack. A repeat is acknowledged and ignored.
- Error codes in an ack: `VALIDATION_ERROR`, `NOT_FOUND` (the visit has ended, so reconnect),
  `RATE_LIMITED` (more than 60 events in 10 seconds on one connection), `INTERNAL_ERROR`.
- Events from one connection are processed in the order they were sent.

### Leaving

When the last connection of a visit closes, the visit ends after an 8 second grace period, unless
the visitor reconnects first (page navigations do). Sockets that die without closing are detected
by Socket.IO's ping and close the same way.

## `/agent`

The dashboard's side. It only listens.

### Connecting

```ts
io(`${API_URL}/agent`, {
  auth: { accessToken: '<the same access token used for REST>', workspaceId: '<uuid>' },
});
```

The server checks the token, then checks that the user is a member of that workspace (any role).
A refused connection arrives as `connect_error` with `error.data.code`: `VALIDATION_ERROR`,
`UNAUTHENTICATED` (bad or expired token) or `NOT_FOUND` (not a member, same answer as REST).

The access token is checked once, when the socket connects. When the dashboard refreshes its
token it should reconnect so the new connection is checked again.

### Receiving

Both messages use the shared envelope (`id`, `type`, `sentAt`, `payload`).

| Event             | `payload`            | Meaning                                               |
| ----------------- | -------------------- | ----------------------------------------------------- |
| `visitor.updated` | a full `LiveVisitor` | a visitor arrived, changed page or became idle/active |
| `visitor.left`    | `{ sessionId }`      | the visit ended                                       |

Only dashboards of that workspace receive them (one room per workspace).

### Loading the starting picture

Sockets only report changes, so a dashboard first loads the current list:

`GET /workspaces/:workspaceId/visitors/live` returns `{ visitors: LiveVisitor[] }` for any member.
A visit is listed if it has not ended and was seen within the last 45 seconds.

The dashboard should open the socket first, then fetch the list, then apply updates by
`sessionId`. That order means nothing that happens between the two is missed.
