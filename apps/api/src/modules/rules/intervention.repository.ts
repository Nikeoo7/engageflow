import type { Intervention } from '@engageflow/contracts';
import type { PrismaClient } from '../../db/prisma.js';
import { AppError } from '../../shared/errors.js';

interface InterventionRow {
  id: string;
  ruleId: string;
  sessionId: string;
  visitorId: string;
  createdAt: Date;
  shownAt: Date | null;
  clickedAt: Date | null;
  dismissedAt: Date | null;
}

function toIntervention(row: InterventionRow): Intervention {
  return {
    id: row.id,
    ruleId: row.ruleId,
    sessionId: row.sessionId,
    visitorId: row.visitorId,
    createdAt: row.createdAt.toISOString(),
    shownAt: row.shownAt?.toISOString() ?? null,
    clickedAt: row.clickedAt?.toISOString() ?? null,
    dismissedAt: row.dismissedAt?.toISOString() ?? null,
  };
}

/** What the widget can report about a message it was shown. */
export type InterventionOutcome = 'shownAt' | 'clickedAt' | 'dismissedAt';

/** `{ shownAt: value }` and so on, written out so TypeScript can check each column name. */
function outcomeColumn(outcome: InterventionOutcome, value: Date | null) {
  switch (outcome) {
    case 'shownAt':
      return { shownAt: value };
    case 'clickedAt':
      return { clickedAt: value };
    case 'dismissedAt':
      return { dismissedAt: value };
  }
}

/**
 * The only place that reads or writes interventions: the record of a rule firing for a visit.
 * Every method takes the `workspaceId`, so tenants stay separate.
 */
export class InterventionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Records that a rule fired for a visit, unless it already did. The database's unique
   * (rule, visit) pair decides, so two checks at the same moment cannot both win:
   * exactly one gets `created: true`, the other gets the existing record.
   */
  async tryCreate(input: {
    workspaceId: string;
    ruleId: string;
    sessionId: string;
    now: Date;
  }): Promise<{ created: boolean; intervention: Intervention }> {
    const { workspaceId, ruleId, sessionId, now } = input;

    return this.prisma.$transaction(async (tx) => {
      // Foreign keys alone do not stop a rule from one workspace being attached to a visit from
      // another, so both are checked against the workspace here.
      const rule = await tx.rule.findFirst({
        where: { id: ruleId, workspaceId },
        select: { id: true },
      });
      const session = await tx.visitorSession.findFirst({
        where: { id: sessionId, workspaceId },
        select: { id: true, visitorId: true },
      });
      if (!rule || !session) throw new AppError('NOT_FOUND', 'Rule or session not found');

      // INSERT ... ON CONFLICT DO NOTHING: a repeat is not an error, it just creates nothing.
      const { count } = await tx.intervention.createMany({
        data: [{ workspaceId, ruleId, sessionId, visitorId: session.visitorId, createdAt: now }],
        skipDuplicates: true,
      });
      const row = await tx.intervention.findUniqueOrThrow({
        where: { ruleId_sessionId: { ruleId, sessionId } },
      });
      return { created: count === 1, intervention: toIntervention(row) };
    });
  }

  /**
   * Records what happened to a message. Scoped to the visit, so a widget can only report on its
   * own interventions, and only the first report counts (a repeat changes nothing).
   * False if there was nothing to update.
   */
  async markOutcome(input: {
    workspaceId: string;
    sessionId: string;
    interventionId: string;
    outcome: InterventionOutcome;
    now: Date;
  }): Promise<boolean> {
    const { count } = await this.prisma.intervention.updateMany({
      where: {
        id: input.interventionId,
        workspaceId: input.workspaceId,
        sessionId: input.sessionId,
        ...outcomeColumn(input.outcome, null), // only while still empty: the first report wins
      },
      data: outcomeColumn(input.outcome, input.now),
    });
    return count === 1;
  }

  /** Which rules already fired for a visit, so the engine does not even try them again. */
  async listFiredRuleIds(workspaceId: string, sessionId: string): Promise<Set<string>> {
    const rows = await this.prisma.intervention.findMany({
      where: { workspaceId, sessionId },
      select: { ruleId: true },
    });
    return new Set(rows.map((row) => row.ruleId));
  }

  /**
   * The most recent intervention sent to a visitor in ANY of their tabs, which the engine uses to
   * space messages out, so a visitor with two tabs open is not shown two popups at once.
   */
  async findLatestForVisitor(workspaceId: string, visitorId: string): Promise<Intervention | null> {
    const row = await this.prisma.intervention.findFirst({
      where: { workspaceId, visitorId },
      orderBy: { createdAt: 'desc' },
    });
    return row ? toIntervention(row) : null;
  }

  /** The most recent intervention of one visit (one tab). */
  async findLatestForSession(workspaceId: string, sessionId: string): Promise<Intervention | null> {
    const row = await this.prisma.intervention.findFirst({
      where: { workspaceId, sessionId },
      orderBy: { createdAt: 'desc' },
    });
    return row ? toIntervention(row) : null;
  }
}
