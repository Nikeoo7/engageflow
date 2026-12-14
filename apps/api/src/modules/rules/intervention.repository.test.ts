import type { RuleInput } from '@engageflow/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { generatePublicKey } from '../../shared/ids.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { TrackingRepository } from '../tracking/tracking.repository.js';
import { InterventionRepository } from './intervention.repository.js';
import { RuleRepository } from './rule.repository.js';

const prisma = createTestPrisma();
const rules = new RuleRepository(prisma);
const interventions = new InterventionRepository(prisma);
const tracking = new TrackingRepository(prisma);

const T0 = new Date('2026-12-14T10:00:00.000Z');
const T1 = new Date('2026-12-14T10:00:05.000Z');
const T2 = new Date('2026-12-14T10:01:00.000Z');

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

const input: RuleInput = {
  name: 'Pricing nudge',
  enabled: true,
  pathMatch: 'EXACT',
  path: '/pricing',
  minSecondsOnPage: 30,
  action: { type: 'show_message', title: 'Need help?', body: 'Talk to us.' },
};

/** A workspace with one rule and one visit. */
async function setup(name = 'Acme') {
  const workspace = await prisma.workspace.create({
    data: { name, publicKey: generatePublicKey() },
  });
  const rule = await rules.create(workspace.id, input);
  const { sessionId, visitorId } = await tracking.startOrResumeSession({
    workspaceId: workspace.id,
    anonymousId: crypto.randomUUID(),
    clientSessionId: crypto.randomUUID(),
    userAgent: null,
    referrer: null,
    now: T0,
  });
  return { workspaceId: workspace.id, ruleId: rule.id, sessionId, visitorId };
}

describe('tryCreate', () => {
  it('records that a rule fired for a visit', async () => {
    const { workspaceId, ruleId, sessionId, visitorId } = await setup();

    const result = await interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T0 });

    expect(result.created).toBe(true);
    expect(result.intervention).toMatchObject({
      ruleId,
      sessionId,
      visitorId,
      createdAt: T0.toISOString(),
      shownAt: null,
      clickedAt: null,
      dismissedAt: null,
    });
  });

  it('fires only once per visit: a repeat creates nothing and returns the same record', async () => {
    const { workspaceId, ruleId, sessionId } = await setup();
    const first = await interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T0 });

    const second = await interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T1 });

    expect(second.created).toBe(false);
    expect(second.intervention.id).toBe(first.intervention.id);
    expect(await prisma.intervention.count()).toBe(1);
  });

  it('lets exactly one of two simultaneous checks win', async () => {
    const { workspaceId, ruleId, sessionId } = await setup();

    const results = await Promise.all([
      interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T0 }),
      interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T0 }),
    ]);

    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await prisma.intervention.count()).toBe(1);
  });

  it('refuses a rule and a visit that belong to different workspaces', async () => {
    const mine = await setup('Mine');
    const theirs = await setup('Theirs');

    await expect(
      interventions.tryCreate({
        workspaceId: mine.workspaceId,
        ruleId: theirs.ruleId,
        sessionId: mine.sessionId,
        now: T0,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      interventions.tryCreate({
        workspaceId: mine.workspaceId,
        ruleId: mine.ruleId,
        sessionId: theirs.sessionId,
        now: T0,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await prisma.intervention.count()).toBe(0);
  });

  it('is removed together with its rule', async () => {
    const { workspaceId, ruleId, sessionId } = await setup();
    await interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T0 });

    await rules.delete(workspaceId, ruleId);

    expect(await prisma.intervention.count()).toBe(0);
  });
});

describe('markOutcome', () => {
  it('records shown, clicked and dismissed separately', async () => {
    const { workspaceId, ruleId, sessionId } = await setup();
    const { intervention } = await interventions.tryCreate({
      workspaceId,
      ruleId,
      sessionId,
      now: T0,
    });
    const base = { workspaceId, sessionId, interventionId: intervention.id };

    expect(await interventions.markOutcome({ ...base, outcome: 'shownAt', now: T1 })).toBe(true);
    expect(await interventions.markOutcome({ ...base, outcome: 'clickedAt', now: T2 })).toBe(true);

    const saved = await interventions.findLatestForSession(workspaceId, sessionId);
    expect(saved).toMatchObject({
      shownAt: T1.toISOString(),
      clickedAt: T2.toISOString(),
      dismissedAt: null,
    });
  });

  it('keeps the first report: a repeat changes nothing', async () => {
    const { workspaceId, ruleId, sessionId } = await setup();
    const { intervention } = await interventions.tryCreate({
      workspaceId,
      ruleId,
      sessionId,
      now: T0,
    });
    const base = {
      workspaceId,
      sessionId,
      interventionId: intervention.id,
      outcome: 'shownAt' as const,
    };

    expect(await interventions.markOutcome({ ...base, now: T1 })).toBe(true);
    expect(await interventions.markOutcome({ ...base, now: T2 })).toBe(false);

    expect((await interventions.findLatestForSession(workspaceId, sessionId))?.shownAt).toBe(
      T1.toISOString(),
    );
  });

  it('lets a visit report only on its own interventions', async () => {
    const mine = await setup('Mine');
    const theirs = await setup('Theirs');
    const { intervention } = await interventions.tryCreate({
      workspaceId: theirs.workspaceId,
      ruleId: theirs.ruleId,
      sessionId: theirs.sessionId,
      now: T0,
    });

    const changed = await interventions.markOutcome({
      workspaceId: mine.workspaceId,
      sessionId: mine.sessionId,
      interventionId: intervention.id,
      outcome: 'dismissedAt',
      now: T1,
    });

    expect(changed).toBe(false);
    expect(
      (await interventions.findLatestForSession(theirs.workspaceId, theirs.sessionId))?.dismissedAt,
    ).toBeNull();
  });
});

describe('findLatestForSession', () => {
  it('returns null when nothing fired, and the newest record when several did', async () => {
    const { workspaceId, ruleId, sessionId } = await setup();
    expect(await interventions.findLatestForSession(workspaceId, sessionId)).toBeNull();

    const second = await rules.create(workspaceId, { ...input, name: 'Second rule' });
    await interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T0 });
    const later = await interventions.tryCreate({
      workspaceId,
      ruleId: second.id,
      sessionId,
      now: T2,
    });

    const latest = await interventions.findLatestForSession(workspaceId, sessionId);
    expect(latest?.id).toBe(later.intervention.id);
  });
});

describe('listFiredRuleIds', () => {
  it('lists the rules that fired for that visit only', async () => {
    const { workspaceId, ruleId, sessionId } = await setup();
    const other = await tracking.startOrResumeSession({
      workspaceId,
      anonymousId: crypto.randomUUID(),
      clientSessionId: crypto.randomUUID(),
      userAgent: null,
      referrer: null,
      now: T0,
    });
    expect((await interventions.listFiredRuleIds(workspaceId, sessionId)).size).toBe(0);

    await interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T0 });

    expect([...(await interventions.listFiredRuleIds(workspaceId, sessionId))]).toEqual([ruleId]);
    expect((await interventions.listFiredRuleIds(workspaceId, other.sessionId)).size).toBe(0);
  });
});

describe('findLatestForVisitor', () => {
  it('finds the latest message across all of a visitor tabs, and not another visitor', async () => {
    const { workspaceId, ruleId, sessionId, visitorId } = await setup();
    const anonymousId = (await prisma.visitor.findUniqueOrThrow({ where: { id: visitorId } }))
      .anonymousId;
    // A second tab of the same visitor, and a different visitor.
    const secondTab = await tracking.startOrResumeSession({
      workspaceId,
      anonymousId,
      clientSessionId: crypto.randomUUID(),
      userAgent: null,
      referrer: null,
      now: T0,
    });
    const stranger = await tracking.startOrResumeSession({
      workspaceId,
      anonymousId: crypto.randomUUID(),
      clientSessionId: crypto.randomUUID(),
      userAgent: null,
      referrer: null,
      now: T0,
    });
    expect(secondTab.visitorId).toBe(visitorId);
    expect(await interventions.findLatestForVisitor(workspaceId, visitorId)).toBeNull();

    const fired = await interventions.tryCreate({ workspaceId, ruleId, sessionId, now: T1 });

    const seenFromSecondTab = await interventions.findLatestForVisitor(
      workspaceId,
      secondTab.visitorId,
    );
    expect(seenFromSecondTab?.id).toBe(fired.intervention.id);
    expect(await interventions.findLatestForVisitor(workspaceId, stranger.visitorId)).toBeNull();
  });
});
