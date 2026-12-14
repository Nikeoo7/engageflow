import type { Intervention, Rule, RuleAction } from '@engageflow/contracts';
import type { TrackingRepository } from '../tracking/tracking.repository.js';
import type { InterventionRepository } from './intervention.repository.js';
import { ruleMatches } from './rule-matcher.js';
import { DEFAULT_SPACING, maySendAnother, type SpacingConfig } from './spacing.js';

/**
 * How the engine hands a message to the visitor's browser. Task 4.4 implements this with the
 * visitor socket; until then nothing is sent (the intervention is still recorded).
 */
export interface InterventionNotifier {
  show(sessionId: string, message: { interventionId: string; action: RuleAction }): void;
}

export const noopNotifier: InterventionNotifier = { show: () => undefined };

export interface EngineDeps {
  /** The enabled rules of a workspace (normally a RuleCache). */
  rules: { get(workspaceId: string): Promise<Rule[]> };
  interventions: InterventionRepository;
  tracking: Pick<TrackingRepository, 'findSession'>;
  notifier: InterventionNotifier;
  now?: () => Date;
  spacing?: SpacingConfig;
}

/**
 * Decides, for one live visitor, whether a rule should fire right now. Called after a visitor opens a
 * page and on every heartbeat.
 *
 * In order:
 *  1. No enabled rules in the workspace: stop (the common case, and cheap).
 *  2. Which rules match this visitor's page, time on page and activity? None: stop.
 *  3. Drop the rules that already fired for this visit (the once-per-visit rule).
 *  4. Was this visitor sent a message too recently, or is one still open (in any tab)? If so, wait.
 *  5. Try the oldest remaining rule. The database's unique (rule, visit) pair has the last word: if
 *     another check got there first, `tryCreate` says so and nothing is sent.
 *  6. If it was created, tell the notifier.
 */
export class InterventionEngine {
  private readonly now: () => Date;
  private readonly spacing: SpacingConfig;
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(private readonly deps: EngineDeps) {
    this.now = deps.now ?? (() => new Date());
    this.spacing = deps.spacing ?? DEFAULT_SPACING;
  }

  /** Returns the intervention that was created, or null when nothing fired. */
  evaluate(ctx: { workspaceId: string; sessionId: string }): Promise<Intervention | null> {
    // A page view and a heartbeat can arrive together. Checking one visit at a time stops both from
    // passing the "too recent?" check before either has recorded its message.
    return this.serialize(ctx.sessionId, () => this.run(ctx));
  }

  private async run(ctx: { workspaceId: string; sessionId: string }): Promise<Intervention | null> {
    const { workspaceId, sessionId } = ctx;

    const rules = await this.deps.rules.get(workspaceId);
    if (rules.length === 0) return null;

    const session = await this.deps.tracking.findSession(workspaceId, sessionId);
    if (!session) return null;

    const now = this.now();
    const matching = rules.filter((rule) => ruleMatches(rule, session, now));
    if (matching.length === 0) return null;

    const alreadyFired = await this.deps.interventions.listFiredRuleIds(workspaceId, sessionId);
    const candidates = matching.filter((rule) => !alreadyFired.has(rule.id));
    if (candidates.length === 0) return null;

    const latest = await this.deps.interventions.findLatestForVisitor(
      workspaceId,
      session.visitorId,
    );
    if (!maySendAnother(latest, now, this.spacing)) return null;

    for (const rule of candidates) {
      const { created, intervention } = await this.deps.interventions.tryCreate({
        workspaceId,
        ruleId: rule.id,
        sessionId,
        now,
      });
      if (!created) continue; // lost a race for this rule: try the next one
      this.deps.notifier.show(sessionId, { interventionId: intervention.id, action: rule.action });
      return intervention; // one message at a time
    }
    return null;
  }

  private serialize<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(key) ?? Promise.resolve();
    const result = previous.then(task, task);
    const tail = result.catch(() => undefined);
    this.queues.set(key, tail);
    void tail.then(() => {
      if (this.queues.get(key) === tail) this.queues.delete(key);
    });
    return result;
  }
}
