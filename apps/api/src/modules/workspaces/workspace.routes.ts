import { Router } from 'express';
import { membersResponseSchema, workspaceResponseSchema } from '@engageflow/contracts';
import { createRequireAuth } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/token-service.js';
import { createLoadWorkspace, getWorkspace, requireRole } from './workspace.middleware.js';
import type { WorkspaceService } from './workspace.service.js';

/**
 * Everything under /workspaces/:workspaceId requires a login AND membership of that workspace.
 * Later modules (leads, rules, chat...) mount on this same path, so they inherit both checks.
 */
export function createWorkspaceRouter(service: WorkspaceService, tokens: TokenService): Router {
  const router = Router();

  router.use(createRequireAuth(tokens));
  router.use('/:workspaceId', createLoadWorkspace(service));

  // Any member.
  router.get('/:workspaceId', async (req, res) => {
    const { workspaceId, role } = getWorkspace(req);
    res.json(workspaceResponseSchema.parse(await service.getWorkspace(workspaceId, role)));
  });

  // ADMIN or OWNER only.
  router.get('/:workspaceId/members', requireRole('ADMIN'), async (req, res) => {
    const { workspaceId } = getWorkspace(req);
    res.json(membersResponseSchema.parse(await service.listMembers(workspaceId)));
  });

  return router;
}
