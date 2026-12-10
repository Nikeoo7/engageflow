import type { AuthContext } from '../modules/auth/auth.middleware.js';

declare global {
  // Express documents this namespace merge as the way to add fields to Request.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth. */
      auth?: AuthContext;
    }
  }
}

export {};
