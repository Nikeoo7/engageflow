import { createHash, randomBytes } from 'node:crypto';

export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** The raw token goes to the browser once. Only the hash is stored. */
export function generateRefreshToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashRefreshToken(token) };
}

// SHA-256 is enough here (unlike passwords): the token is 256 random bits,
// so there is nothing to brute-force, and lookups need a fast deterministic hash.
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
