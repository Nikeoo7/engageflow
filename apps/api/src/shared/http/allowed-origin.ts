import type { RequestHandler } from 'express';
import { AppError } from '../errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Rejects state-changing requests that a browser sends from a site we do not trust.
 * Browsers always attach an `Origin` header to cross-site POSTs, and a page cannot fake it.
 * Requests with no Origin (curl, server-to-server) are not browser attacks, so they pass.
 * This is what protects the cookie-based refresh and logout endpoints from CSRF.
 */
export function requireAllowedOrigin(allowed: readonly string[]): RequestHandler {
  const allowedSet = new Set(allowed);
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.get('origin');
    if (origin !== undefined && !allowedSet.has(origin)) {
      throw new AppError('FORBIDDEN', 'Origin not allowed');
    }
    next();
  };
}
