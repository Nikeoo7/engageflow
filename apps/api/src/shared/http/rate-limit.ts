import { rateLimit } from 'express-rate-limit';
import { AppError } from '../errors.js';

export interface RateLimitRule {
  windowMs: number;
  /** Requests allowed per client IP within the window. */
  limit: number;
  /** Count only responses with status 400 or above, so successful use never adds up. */
  onlyFailures?: boolean;
}

/** An in-memory limiter per client IP. Over the limit, the shared error handler sends a 429. */
export function createRateLimiter(rule: RateLimitRule) {
  return rateLimit({
    windowMs: rule.windowMs,
    limit: rule.limit,
    skipSuccessfulRequests: rule.onlyFailures ?? false,
    standardHeaders: 'draft-7', // RateLimit and Retry-After headers
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        new AppError('RATE_LIMITED', 'Too many attempts. Please wait a few minutes and try again.'),
      );
    },
  });
}
