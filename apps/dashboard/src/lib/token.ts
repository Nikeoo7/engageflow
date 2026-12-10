/**
 * True if the access token is expired, or will be within `skewSeconds`.
 * A JWT's payload is readable by anyone, so the browser can see `exp` and refresh early.
 * This is only a convenience: the API always does its own, authoritative check.
 */
export function isTokenExpired(token: string, skewSeconds = 30, nowMs = Date.now()): boolean {
  try {
    const payload = token.split('.')[1];
    if (!payload) return true;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const { exp } = JSON.parse(json) as { exp?: unknown };
    if (typeof exp !== 'number') return true;
    return exp - skewSeconds <= nowMs / 1000;
  } catch {
    // Anything unreadable is treated as expired, which just causes a refresh.
    return true;
  }
}
