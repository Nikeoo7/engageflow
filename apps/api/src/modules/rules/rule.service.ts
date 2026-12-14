import {
  MAX_RULES_PER_WORKSPACE,
  type Rule,
  type RuleInput,
  type RulesResponse,
  type RuleUpdate,
} from '@engageflow/contracts';
import { AppError } from '../../shared/errors.js';
import type { RuleRepository } from './rule.repository.js';

/** The rules a business owner manages. Who may call these is decided by the router. */
export class RuleService {
  constructor(private readonly repo: RuleRepository) {}

  async list(workspaceId: string): Promise<RulesResponse> {
    return { rules: await this.repo.list(workspaceId) };
  }

  async create(workspaceId: string, input: RuleInput): Promise<Rule> {
    // Every live visitor is checked against every enabled rule, so the number is capped.
    // (Two requests at the very same moment could overshoot by one. Only admins can create
    // rules, so this is accepted rather than locked.)
    if ((await this.repo.count(workspaceId)) >= MAX_RULES_PER_WORKSPACE) {
      throw new AppError(
        'CONFLICT',
        `A workspace can have at most ${MAX_RULES_PER_WORKSPACE} rules`,
      );
    }
    return this.repo.create(workspaceId, input);
  }

  async update(workspaceId: string, ruleId: string, changes: RuleUpdate): Promise<Rule> {
    const rule = await this.repo.update(workspaceId, ruleId, changes);
    if (!rule) throw new AppError('NOT_FOUND', 'Rule not found');
    return rule;
  }

  async delete(workspaceId: string, ruleId: string): Promise<void> {
    if (!(await this.repo.delete(workspaceId, ruleId))) {
      throw new AppError('NOT_FOUND', 'Rule not found');
    }
  }
}
