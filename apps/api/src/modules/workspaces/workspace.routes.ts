import { Router } from 'express';
import {
  liveVisitorsResponseSchema,
  membersResponseSchema,
  workspaceResponseSchema,
} from '@engageflow/contracts';
import type { LiveVisitorsService } from '../tracking/live-visitors.service.js';
import { createRequireAuth } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/token-service.js';
import { createLoadWorkspace, getWorkspace, requireRole } from './workspace.middleware.js';
import type { WorkspaceService } from './workspace.service.js';

/**
 * Everything under /workspaces/:workspaceId requires a login AND membership of that workspace.
 * Later modules (leads, rules, chat...) mount on this same path, so they inherit both checks.
 */
export function createWorkspaceRouter(
  service: WorkspaceService,
  tokens: TokenService,
  liveVisitors: LiveVisitorsService,
  rules: Router,
): Router {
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

  // Any member: who is on the site right now. Live changes then arrive over the /agent socket.
  router.get('/:workspaceId/visitors/live', async (req, res) => {
    const { workspaceId } = getWorkspace(req);
    res.json(liveVisitorsResponseSchema.parse(await liveVisitors.list(workspaceId)));
  });

  // Rules: everyone reads, ADMIN and OWNER write (see the rules router).
  router.use('/:workspaceId/rules', rules);

  return router;
}
