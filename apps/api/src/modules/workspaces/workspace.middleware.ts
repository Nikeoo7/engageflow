import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import type { Role } from '@engageflow/contracts';
import { AppError } from '../../shared/errors.js';
import { getAuth } from '../auth/auth.middleware.js';
import { hasAtLeastRole } from './roles.js';
import type { WorkspaceService } from './workspace.service.js';

export interface WorkspaceContext {
  workspaceId: string;
  role: Role;
}

const uuid = z.uuid();

/**
 * Runs on `/:workspaceId/...` after requireAuth. Looks up the caller's membership in the
 * database (never in the token, so role changes apply immediately) and stores it on `req.workspace`.
 * A non-member gets the same 404 as a workspace that does not exist, so outsiders cannot
 * find out which workspaces exist.
 */
export function createLoadWorkspace(service: WorkspaceService): RequestHandler {
  return async (req, _res, next) => {
    const workspaceId = uuid.safeParse(req.params['workspaceId']);
    if (!workspaceId.success) throw new AppError('NOT_FOUND', 'Workspace not found');

    const role = await service.getMembershipRole(getAuth(req).userId, workspaceId.data);
    if (!role) throw new AppError('NOT_FOUND', 'Workspace not found');

    req.workspace = { workspaceId: workspaceId.data, role };
    next();
  };
}

/** Allows the request only for this role or a higher one. Must run after createLoadWorkspace. */
export function requireRole(minimum: Role): RequestHandler {
  return (req, _res, next) => {
    if (!hasAtLeastRole(getWorkspace(req).role, minimum)) {
      throw new AppError('FORBIDDEN', 'You do not have permission to do this');
    }
    next();
  };
}

/** Use inside handlers behind createLoadWorkspace. Throws if the middleware was forgotten. */
export function getWorkspace(req: Request): WorkspaceContext {
  if (!req.workspace) throw new AppError('INTERNAL_ERROR', 'Workspace context is missing');
  return req.workspace;
}
