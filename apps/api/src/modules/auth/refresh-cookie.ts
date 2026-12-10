import type { Request, Response } from 'express';
import { REFRESH_TOKEN_TTL_MS } from './refresh-token.js';

const COOKIE_NAME = 'refresh_token';
// Only sent to /auth/* routes, never to the rest of the API.
const COOKIE_PATH = '/auth';

export interface RefreshCookie {
  set(res: Response, token: string): void;
  clear(res: Response): void;
  read(req: Request): string | undefined;
}

/** Reads one cookie from a Cookie header without needing the cookie-parser package. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0 || part.slice(0, eq).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * In production the dashboard and API live on different sites, so the cookie must be
 * `SameSite=None; Secure`. In local development both run on localhost over http, where
 * `Lax` without `Secure` works.
 */
export function createRefreshCookie({ secure }: { secure: boolean }): RefreshCookie {
  const options = {
    httpOnly: true,
    secure,
    sameSite: secure ? ('none' as const) : ('lax' as const),
    path: COOKIE_PATH,
  };
  return {
    set: (res, token) => {
      res.cookie(COOKIE_NAME, token, { ...options, maxAge: REFRESH_TOKEN_TTL_MS });
    },
    clear: (res) => {
      res.clearCookie(COOKIE_NAME, options);
    },
    read: (req) => readCookie(req.get('cookie'), COOKIE_NAME),
  };
}
