# ADR 011: Hash passwords with scrypt from `node:crypto`

## Status

Accepted

## Context

Passwords must be stored with a slow, salted, memory-hard hash. Argon2id is the usual first
choice, but the common Node packages (`argon2`, `bcrypt`) compile native code, which adds install
friction on every machine and in CI.

## Decision

Use `scrypt` from Node's built-in `node:crypto`, with a random 16-byte salt per password and the
OWASP-recommended cost (N=2^17, r=8, p=1). The hash is stored as
`scrypt$N$r$p$salt$hash`, so the cost can be raised later while old hashes still verify.
Verification uses `timingSafeEqual`. The hasher sits behind a small `PasswordHasher` interface.

## Alternatives considered

- **argon2id** (`argon2` package): the strongest default, but needs a native build.
- **bcrypt**: widely used, but truncates passwords at 72 bytes and is less memory-hard.

## Consequences

- No extra dependency and nothing to compile.
- Each hash uses about 128 MB for a moment, so many simultaneous logins need rate limiting (planned).
- Switching to argon2id later only means a new `PasswordHasher` implementation.
