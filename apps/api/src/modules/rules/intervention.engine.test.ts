import type { RuleAction, RuleInput } from '@engageflow/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { generatePublicKey } from '../../shared/ids.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { TrackingRepository } from '../tracking/tracking.repository.js';
import { InterventionEngine } from './intervention.engine.js';
import { InterventionRepository } from './intervention.repository.js';
import { RuleCache } from './rule-cache.js';
import { RuleRepository } from './rule.repository.js';
import { DEFAULT_SPACING } from './spacing.js';

const prisma = createTestPrisma();
const rules = new RuleRepository(prisma);
const interventions = new InterventionRepository(prisma);
const tracking = new TrackingRepository(prisma);

const T0 = new Date('2026-12-14T10:00:00.000Z');
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

let clock: Date;
let shown: { sessionId: string; interventionId: string; action: RuleAction }[];
let engine: InterventionEngine;

beforeEach(async () => {
  await resetDatabase(prisma);
  clock = T0;
  shown = [];
  engine = new InterventionEngine({
    // A cache time of zero: rule changes in a test apply at once.
    rules: new RuleCache((workspaceId) => rules.listEnabled(workspaceId), 0),
    interventions,
    tracking,
    notifier: {
      show: (sessionId, message) => {
        shown.push({ sessionId, ...message });
      },
    },
    now: () => clock,
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

const action: RuleAction = { type: 'show_message', title: 'Need help?', body: 'Talk to us.' };

function ruleInput(overrides: Partial<RuleInput> = {}): RuleInput {
  return {
    name: 'Pricing nudge',
    enabled: true,
    pathMatch: 'EXACT',
    path: '/pricing',
    minSecondsOnPage: 30,
    action,
    ...overrides,
  };
}

async function createWorkspace(name = 'Acme') {
  const workspace = await prisma.workspace.create({
    data: { name, publicKey: generatePublicKey() },
  });
  return workspace.id;
}

/** A visitor who opened `path` at `since`. Pass `anonymousId` again for a second tab of the same visitor. */
async function visit(
  workspaceId: string,
  options: { path?: string; since?: Date; anonymousId?: string } = {},
) {
  const since = options.since ?? T0;
  const { sessionId, visitorId } = await tracking.startOrResumeSession({
    workspaceId,
    anonymousId: options.anonymousId ?? crypto.randomUUID(),
    clientSessionId: crypto.randomUUID(),
    userAgent: null,
    referrer: null,
    now: since,
  });
  await tracking.recordEvent({
    workspaceId,
    sessionId,
    clientEventId: crypto.randomUUID(),
    type: 'PAGE_VIEW',
    path: options.path ?? '/pricing',
    sentAt: since,
    now: since,
  });
  return { workspaceId, sessionId, visitorId };
}

describe('matching', () => {
  it('fires once the visitor has been on the page long enough, and tells the notifier', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput());
    const ctx = await visit(workspaceId);

    clock = at(29);
    expect(await engine.evaluate(ctx)).toBeNull();
    expect(shown).toHaveLength(0);

    clock = at(30);
    const fired = await engine.evaluate(ctx);

    expect(fired).not.toBeNull();
    expect(shown).toEqual([{ sessionId: ctx.sessionId, interventionId: fired?.id, action }]);
    expect(await prisma.intervention.count()).toBe(1);
  });

  it('fires straight away for a rule with zero seconds', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput({ minSecondsOnPage: 0 }));
    const ctx = await visit(workspaceId);

    expect(await engine.evaluate(ctx)).not.toBeNull();
  });

  it('does nothing on another page', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput());
    const ctx = await visit(workspaceId, { path: '/about' });

    clock = at(120);

    expect(await engine.evaluate(ctx)).toBeNull();
  });

  it('matches pages below a PREFIX rule', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput({ pathMatch: 'PREFIX', path: '/products' }));
    const ctx = await visit(workspaceId, { path: '/products/lamps' });

    clock = at(30);

    expect(await engine.evaluate(ctx)).not.toBeNull();
  });

  it('does nothing for an idle visitor, and fires once they are active again', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput());
    const ctx = await visit(workspaceId);
    await tracking.touchSession({ ...ctx, idle: true, now: at(20) });
    clock = at(60);

    expect(await engine.evaluate(ctx)).toBeNull();

    await tracking.touchSession({ ...ctx, idle: false, now: at(61) });
    clock = at(61);
    expect(await engine.evaluate(ctx)).not.toBeNull();
  });

  it('ignores disabled rules and the rules of another workspace', async () => {
    const mine = await createWorkspace('Mine');
    const theirs = await createWorkspace('Theirs');
    await rules.create(mine, ruleInput({ enabled: false }));
    await rules.create(theirs, ruleInput());
    const ctx = await visit(mine);
    clock = at(60);

    expect(await engine.evaluate(ctx)).toBeNull();
    expect(await prisma.intervention.count()).toBe(0);
  });

  it('does nothing for a workspace without rules, or a visit that does not exist', async () => {
    const workspaceId = await createWorkspace();
    const ctx = await visit(workspaceId);
    clock = at(60);
    expect(await engine.evaluate(ctx)).toBeNull();

    await rules.create(workspaceId, ruleInput());
    expect(
      await engine.evaluate({ workspaceId, sessionId: '019b0000-0000-7000-8000-000000000000' }),
    ).toBeNull();
  });
});

describe('once per visit', () => {
  it('does not fire the same rule again for the same visit', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput());
    const ctx = await visit(workspaceId);

    clock = at(30);
    expect(await engine.evaluate(ctx)).not.toBeNull();
    clock = at(30 + DEFAULT_SPACING.minGapMs * 2);
    expect(await engine.evaluate(ctx)).toBeNull();

    expect(shown).toHaveLength(1);
  });

  it('fires the same rule for a different visit', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput());
    const first = await visit(workspaceId);
    const second = await visit(workspaceId);

    clock = at(30);

    expect(await engine.evaluate(first)).not.toBeNull();
    expect(await engine.evaluate(second)).not.toBeNull();
  });
});

describe('spacing between messages', () => {
  async function twoRules() {
    const workspaceId = await createWorkspace();
    const a = await rules.create(workspaceId, ruleInput({ name: 'First' }));
    const b = await rules.create(workspaceId, ruleInput({ name: 'Second' }));
    return { workspaceId, a, b, ctx: await visit(workspaceId) };
  }

  it('sends the oldest matching rule first and waits before the next one', async () => {
    const { a, b, ctx } = await twoRules();

    clock = at(30);
    const first = await engine.evaluate(ctx);
    expect(first?.ruleId).toBe(a.id);

    clock = at(40);
    expect(await engine.evaluate(ctx)).toBeNull();

    clock = at(30 + DEFAULT_SPACING.minGapMs / 1000 + 1);
    const second = await engine.evaluate(ctx);
    expect(second?.ruleId).toBe(b.id);
  });

  it('keeps waiting while the previous message is still open, until it is dismissed', async () => {
    const { workspaceId, ctx } = await twoRules();
    clock = at(30);
    const first = await engine.evaluate(ctx);
    await interventions.markOutcome({
      workspaceId,
      sessionId: ctx.sessionId,
      interventionId: first?.id ?? '',
      outcome: 'shownAt',
      now: at(31),
    });

    clock = at(100);
    expect(await engine.evaluate(ctx)).toBeNull();

    await interventions.markOutcome({
      workspaceId,
      sessionId: ctx.sessionId,
      interventionId: first?.id ?? '',
      outcome: 'dismissedAt',
      now: at(101),
    });
    clock = at(102);
    expect(await engine.evaluate(ctx)).not.toBeNull();
  });

  it('does not show a second tab of the same visitor a message right after the first', async () => {
    const workspaceId = await createWorkspace();
    await rules.create(workspaceId, ruleInput());
    const anonymousId = crypto.randomUUID();
    const firstTab = await visit(workspaceId, { anonymousId });
    const secondTab = await visit(workspaceId, { anonymousId });
    expect(secondTab.visitorId).toBe(firstTab.visitorId);

    clock = at(30);
    expect(await engine.evaluate(firstTab)).not.toBeNull();
    clock = at(40);
    expect(await engine.evaluate(secondTab)).toBeNull();

    // Once the gap has passed, the second tab is a different visit, so the rule may fire there too.
    clock = at(95);
    expect(await engine.evaluate(secondTab)).not.toBeNull();
  });

  it('lets two checks at the same moment send only one message', async () => {
    const { ctx } = await twoRules();
    clock = at(30);

    const results = await Promise.all([engine.evaluate(ctx), engine.evaluate(ctx)]);

    expect(results.filter((r) => r !== null)).toHaveLength(1);
    expect(shown).toHaveLength(1);
    expect(await prisma.intervention.count()).toBe(1);
  });
});
