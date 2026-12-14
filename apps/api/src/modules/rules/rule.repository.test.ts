import type { RuleInput } from '@engageflow/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { generatePublicKey } from '../../shared/ids.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';
import { RuleRepository } from './rule.repository.js';

const prisma = createTestPrisma();
const repo = new RuleRepository(prisma);
const MISSING_ID = '019b0000-0000-7000-8000-000000000000';

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createWorkspace(name = 'Acme') {
  const workspace = await prisma.workspace.create({
    data: { name, publicKey: generatePublicKey() },
  });
  return workspace.id;
}

function ruleInput(overrides: Partial<RuleInput> = {}): RuleInput {
  return {
    name: 'Pricing nudge',
    enabled: true,
    pathMatch: 'EXACT',
    path: '/pricing',
    minSecondsOnPage: 30,
    action: {
      type: 'show_message',
      title: 'Need help?',
      body: 'Talk to us about plans.',
      button: { label: 'Chat now', url: 'https://example.com/plans' },
    },
    ...overrides,
  };
}

describe('create and find', () => {
  it('saves a rule and returns it with its action intact', async () => {
    const workspaceId = await createWorkspace();

    const created = await repo.create(workspaceId, ruleInput());

    expect(created).toMatchObject({
      name: 'Pricing nudge',
      enabled: true,
      pathMatch: 'EXACT',
      path: '/pricing',
      minSecondsOnPage: 30,
    });
    expect(created.action).toEqual(ruleInput().action);
    expect(await repo.findById(workspaceId, created.id)).toEqual(created);
  });

  it('saves a message without a button', async () => {
    const workspaceId = await createWorkspace();
    const action = { type: 'show_message' as const, title: 'Hi', body: 'Welcome back.' };

    const created = await repo.create(workspaceId, ruleInput({ action }));

    expect(created.action).toEqual(action);
  });

  it('does not find a rule through another workspace', async () => {
    const mine = await createWorkspace('Mine');
    const theirs = await createWorkspace('Theirs');
    const rule = await repo.create(mine, ruleInput());

    expect(await repo.findById(theirs, rule.id)).toBeNull();
    expect(await repo.findById(mine, MISSING_ID)).toBeNull();
  });
});

describe('list, listEnabled and count', () => {
  it('lists only the workspace rules, oldest first', async () => {
    const mine = await createWorkspace('Mine');
    const theirs = await createWorkspace('Theirs');
    const first = await repo.create(mine, ruleInput({ name: 'First' }));
    const second = await repo.create(mine, ruleInput({ name: 'Second' }));
    await repo.create(theirs, ruleInput({ name: 'Not mine' }));

    const rules = await repo.list(mine);

    expect(rules.map((r) => r.id)).toEqual([first.id, second.id]);
    expect(await repo.count(mine)).toBe(2);
    expect(await repo.count(theirs)).toBe(1);
  });

  it('leaves disabled rules out of the enabled list', async () => {
    const workspaceId = await createWorkspace();
    const on = await repo.create(workspaceId, ruleInput({ name: 'On' }));
    await repo.create(workspaceId, ruleInput({ name: 'Off', enabled: false }));

    const rules = await repo.listEnabled(workspaceId);

    expect(rules.map((r) => r.id)).toEqual([on.id]);
  });
});

describe('update', () => {
  it('changes only the fields given and moves updatedAt forward', async () => {
    const workspaceId = await createWorkspace();
    const rule = await repo.create(workspaceId, ruleInput());
    await new Promise((resolve) => setTimeout(resolve, 5));

    const updated = await repo.update(workspaceId, rule.id, {
      enabled: false,
      minSecondsOnPage: 60,
    });

    expect(updated).toMatchObject({ enabled: false, minSecondsOnPage: 60, name: 'Pricing nudge' });
    expect(updated?.createdAt).toBe(rule.createdAt);
    expect(new Date(updated?.updatedAt ?? 0).getTime()).toBeGreaterThan(
      new Date(rule.updatedAt).getTime(),
    );
  });

  it('returns null for a rule that is missing or belongs to another workspace', async () => {
    const mine = await createWorkspace('Mine');
    const theirs = await createWorkspace('Theirs');
    const rule = await repo.create(mine, ruleInput());

    expect(await repo.update(theirs, rule.id, { enabled: false })).toBeNull();
    expect(await repo.update(mine, MISSING_ID, { enabled: false })).toBeNull();
    expect((await repo.findById(mine, rule.id))?.enabled).toBe(true);
  });
});

describe('delete', () => {
  it('deletes a rule', async () => {
    const workspaceId = await createWorkspace();
    const rule = await repo.create(workspaceId, ruleInput());

    expect(await repo.delete(workspaceId, rule.id)).toBe(true);
    expect(await repo.findById(workspaceId, rule.id)).toBeNull();
  });

  it('cannot delete through another workspace', async () => {
    const mine = await createWorkspace('Mine');
    const theirs = await createWorkspace('Theirs');
    const rule = await repo.create(mine, ruleInput());

    expect(await repo.delete(theirs, rule.id)).toBe(false);
    expect(await repo.findById(mine, rule.id)).not.toBeNull();
  });
});
