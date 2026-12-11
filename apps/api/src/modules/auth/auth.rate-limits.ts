import type { RateLimitRule } from '../../shared/http/rate-limit.js';

export interface AuthRateLimits {
  login: RateLimitRule;
  register: RateLimitRule;
  refresh: RateLimitRule;
}

const MINUTE = 60_000;

export const DEFAULT_AUTH_RATE_LIMITS: AuthRateLimits = {
  // Only failed logins count, so people who type the right password are never blocked.
  login: { windowMs: 15 * MINUTE, limit: 10, onlyFailures: true },
  register: { windowMs: 60 * MINUTE, limit: 5 },
  // The dashboard refreshes on every page load, so this is more generous.
  refresh: { windowMs: 15 * MINUTE, limit: 60 },
};
