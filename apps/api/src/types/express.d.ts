import type { AuthContext } from '../modules/auth/auth.middleware.js';
import type { WorkspaceContext } from '../modules/workspaces/workspace.middleware.js';

declare global {
  // Express documents this namespace merge as the way to add fields to Request.
  namespace Express {
    interface Request {
      /** Set by requireAuth. */
      auth?: AuthContext;
      /** Set by createLoadWorkspace on /workspaces/:workspaceId routes. */
      workspace?: WorkspaceContext;
    }
  }
}

export {};
