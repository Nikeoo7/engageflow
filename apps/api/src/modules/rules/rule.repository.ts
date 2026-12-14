import { ruleActionSchema, type Rule, type RuleInput } from '@engageflow/contracts';
import type { PrismaClient } from '../../db/prisma.js';

interface RuleRow {
  id: string;
  name: string;
  enabled: boolean;
  pathMatch: 'EXACT' | 'PREFIX';
  path: string;
  minSecondsOnPage: number;
  action: unknown;
  createdAt: Date;
  updatedAt: Date;
}

function toRule(row: RuleRow): Rule {
  return {
    id: row.id,
    name: row.name,
    enabled: row.enabled,
    pathMatch: row.pathMatch,
    path: row.path,
    minSecondsOnPage: row.minSecondsOnPage,
    // The action is JSON in the database. Checking it on the way out means a bad row fails here,
    // loudly, instead of reaching a visitor's browser.
    action: ruleActionSchema.parse(row.action),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * The only place that reads or writes rules. Every method takes a `workspaceId` and uses it in
 * the query, so one workspace can never see or change another's rules.
 */
export class RuleRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(workspaceId: string, input: RuleInput): Promise<Rule> {
    const row = await this.prisma.rule.create({ data: { workspaceId, ...input } });
    return toRule(row);
  }

  /** Oldest first, so the list does not reorder itself when a rule is edited. */
  async list(workspaceId: string): Promise<Rule[]> {
    const rows = await this.prisma.rule.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toRule);
  }

  /** The rules the engine checks visitors against. */
  async listEnabled(workspaceId: string): Promise<Rule[]> {
    const rows = await this.prisma.rule.findMany({
      where: { workspaceId, enabled: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toRule);
  }

  async findById(workspaceId: string, ruleId: string): Promise<Rule | null> {
    const row = await this.prisma.rule.findFirst({ where: { id: ruleId, workspaceId } });
    return row ? toRule(row) : null;
  }

  count(workspaceId: string): Promise<number> {
    return this.prisma.rule.count({ where: { workspaceId } });
  }

  /** Changes only the fields given. `null` if the rule does not exist in this workspace. */
  async update(
    workspaceId: string,
    ruleId: string,
    changes: Partial<RuleInput>,
  ): Promise<Rule | null> {
    const { count } = await this.prisma.rule.updateMany({
      where: { id: ruleId, workspaceId },
      data: changes,
    });
    return count === 0 ? null : this.findById(workspaceId, ruleId);
  }

  /** Also deletes the rule's intervention history. False if the rule was not found. */
  async delete(workspaceId: string, ruleId: string): Promise<boolean> {
    const { count } = await this.prisma.rule.deleteMany({ where: { id: ruleId, workspaceId } });
    return count === 1;
  }
}
