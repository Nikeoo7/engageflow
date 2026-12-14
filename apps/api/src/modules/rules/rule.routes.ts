import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  ruleInputSchema,
  ruleSchema,
  rulesResponseSchema,
  ruleUpdateSchema,
} from '@engageflow/contracts';
import { AppError } from '../../shared/errors.js';
import { getWorkspace, requireRole } from '../workspaces/workspace.middleware.js';
import type { RuleService } from './rule.service.js';

const uuid = z.uuid();

/** A malformed id gets the same 404 as one that does not exist. */
function getRuleId(req: Request): string {
  const ruleId = uuid.safeParse(req.params['ruleId']);
  if (!ruleId.success) throw new AppError('NOT_FOUND', 'Rule not found');
  return ruleId.data;
}

/**
 * Mounted at /workspaces/:workspaceId/rules, after login and membership have been checked
 * (see the workspace router), so `getWorkspace(req)` always holds the caller's workspace and role.
 * Everyone in the workspace may read rules; only ADMIN and OWNER may change them.
 */
export function createRuleRouter(service: RuleService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { workspaceId } = getWorkspace(req);
    res.json(rulesResponseSchema.parse(await service.list(workspaceId)));
  });

  router.post('/', requireRole('ADMIN'), async (req, res) => {
    const { workspaceId } = getWorkspace(req);
    const input = ruleInputSchema.parse(req.body);
    res.status(201).json(ruleSchema.parse(await service.create(workspaceId, input)));
  });

  router.patch('/:ruleId', requireRole('ADMIN'), async (req, res) => {
    const { workspaceId } = getWorkspace(req);
    const changes = ruleUpdateSchema.parse(req.body);
    res.json(ruleSchema.parse(await service.update(workspaceId, getRuleId(req), changes)));
  });

  router.delete('/:ruleId', requireRole('ADMIN'), async (req, res) => {
    const { workspaceId } = getWorkspace(req);
    await service.delete(workspaceId, getRuleId(req));
    res.status(204).end();
  });

  return router;
}
