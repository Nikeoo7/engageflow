import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  MAX_RULES_PER_WORKSPACE,
  ruleSchema,
  rulesResponseSchema,
} from '@engageflow/contracts';
import { createTestApp } from '../../test/app.js';
import { createAccounts } from '../../test/accounts.js';
import { createTestPrisma, resetDatabase } from '../../test/db.js';

const prisma = createTestPrisma();
const app = createTestApp(prisma);
const { signUp, addMember } = createAccounts(app, prisma);

const MISSING_ID = '019b0000-0000-7000-8000-000000000000';

const validRule = {
  name: 'Pricing nudge',
  pathMatch: 'EXACT',
  path: '/pricing',
  minSecondsOnPage: 30,
  action: { type: 'show_message', title: 'Need help?', body: 'Talk to us about plans.' },
};

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

function call(
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  token?: string,
  body?: object,
) {
  let req = request(app)[method](path);
  if (token) req = req.set('Authorization', `Bearer ${token}`);
  return body ? req.send(body) : req;
}

const rulesPath = (workspaceId: string) => `/workspaces/${workspaceId}/rules`;

async function createRule(workspaceId: string, token: string, body: object = validRule) {
  const res = await call('post', rulesPath(workspaceId), token, body);
  expect(res.status).toBe(201);
  return ruleSchema.parse(res.body);
}

describe('GET /workspaces/:workspaceId/rules', () => {
  it('returns an empty list for a new workspace', async () => {
    const owner = await signUp('Asha');

    const res = await call('get', rulesPath(owner.workspaceId), owner.token);

    expect(res.status).toBe(200);
    expect(rulesResponseSchema.parse(res.body)).toEqual({ rules: [] });
  });

  it('lets an AGENT read the rules', async () => {
    const owner = await signUp('Asha');
    const agent = await addMember('Eli', owner.workspaceId, 'AGENT');
    const rule = await createRule(owner.workspaceId, owner.token);

    const res = await call('get', rulesPath(owner.workspaceId), agent.token);

    expect(res.status).toBe(200);
    expect(rulesResponseSchema.parse(res.body).rules.map((r) => r.id)).toEqual([rule.id]);
  });

  it('only returns the rules of that workspace', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');
    await createRule(ben.workspaceId, ben.token);

    const res = await call('get', rulesPath(asha.workspaceId), asha.token);

    expect(rulesResponseSchema.parse(res.body).rules).toEqual([]);
  });

  it('requires a login and membership', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');

    expect((await call('get', rulesPath(asha.workspaceId))).status).toBe(401);
    expect((await call('get', rulesPath(asha.workspaceId), ben.token)).status).toBe(404);
  });
});

describe('POST /workspaces/:workspaceId/rules', () => {
  it.each(['OWNER', 'ADMIN'] as const)(
    'lets an %s create a rule, enabled by default',
    async (role) => {
      const owner = await signUp('Asha');
      const user = role === 'OWNER' ? owner : await addMember('Dev', owner.workspaceId, role);

      const res = await call('post', rulesPath(owner.workspaceId), user.token, validRule);

      expect(res.status).toBe(201);
      expect(ruleSchema.parse(res.body)).toMatchObject({
        name: 'Pricing nudge',
        enabled: true,
        path: '/pricing',
        minSecondsOnPage: 30,
      });
    },
  );

  it('forbids an AGENT and saves nothing', async () => {
    const owner = await signUp('Asha');
    const agent = await addMember('Eli', owner.workspaceId, 'AGENT');

    const res = await call('post', rulesPath(owner.workspaceId), agent.token, validRule);

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('FORBIDDEN');
    expect(await prisma.rule.count()).toBe(0);
  });

  it.each([
    ['a path without a leading slash', { path: 'pricing' }],
    ['too many seconds', { minSecondsOnPage: 99999 }],
    ['an unknown match type', { pathMatch: 'REGEX' }],
    ['an empty name', { name: '   ' }],
    [
      'a javascript: button link',
      {
        action: {
          type: 'show_message',
          title: 'Hi',
          body: 'There',
          button: { label: 'Go', url: 'javascript:alert(1)' },
        },
      },
    ],
  ])('rejects %s', async (_label, change) => {
    const owner = await signUp('Asha');

    const res = await call('post', rulesPath(owner.workspaceId), owner.token, {
      ...validRule,
      ...change,
    });

    expect(res.status).toBe(400);
    expect(apiErrorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
    expect(await prisma.rule.count()).toBe(0);
  });

  it('stops at the rule limit', async () => {
    const owner = await signUp('Asha');
    await prisma.rule.createMany({
      data: Array.from({ length: MAX_RULES_PER_WORKSPACE - 1 }, (_, i) => ({
        workspaceId: owner.workspaceId,
        name: `Rule ${i}`,
        pathMatch: 'EXACT' as const,
        path: '/',
        minSecondsOnPage: 0,
        action: validRule.action,
      })),
    });

    const last = await call('post', rulesPath(owner.workspaceId), owner.token, validRule);
    const over = await call('post', rulesPath(owner.workspaceId), owner.token, validRule);

    expect(last.status).toBe(201);
    expect(over.status).toBe(409);
    expect(apiErrorResponseSchema.parse(over.body).error.code).toBe('CONFLICT');
    expect(await prisma.rule.count()).toBe(MAX_RULES_PER_WORKSPACE);
  });
});

describe('PATCH /workspaces/:workspaceId/rules/:ruleId', () => {
  it('changes only the fields sent, and a disabled rule stays disabled', async () => {
    const owner = await signUp('Asha');
    const rule = await createRule(owner.workspaceId, owner.token, { ...validRule, enabled: false });

    const res = await call('patch', `${rulesPath(owner.workspaceId)}/${rule.id}`, owner.token, {
      name: 'Renamed',
    });

    expect(res.status).toBe(200);
    expect(ruleSchema.parse(res.body)).toMatchObject({
      name: 'Renamed',
      enabled: false,
      path: '/pricing',
      minSecondsOnPage: 30,
    });
  });

  it('replaces the whole action instead of merging it', async () => {
    const owner = await signUp('Asha');
    const rule = await createRule(owner.workspaceId, owner.token, {
      ...validRule,
      action: {
        type: 'show_message',
        title: 'Old',
        body: 'Old body',
        button: { label: 'Go', url: 'https://example.com' },
      },
    });
    const action = { type: 'show_message', title: 'New', body: 'New body' };

    const res = await call('patch', `${rulesPath(owner.workspaceId)}/${rule.id}`, owner.token, {
      action,
    });

    expect(ruleSchema.parse(res.body).action).toEqual(action);
  });

  it('rejects an empty change and an invalid value', async () => {
    const owner = await signUp('Asha');
    const rule = await createRule(owner.workspaceId, owner.token);
    const path = `${rulesPath(owner.workspaceId)}/${rule.id}`;

    expect((await call('patch', path, owner.token, {})).status).toBe(400);
    expect((await call('patch', path, owner.token, { path: 'nope' })).status).toBe(400);
  });

  it('forbids an AGENT', async () => {
    const owner = await signUp('Asha');
    const agent = await addMember('Eli', owner.workspaceId, 'AGENT');
    const rule = await createRule(owner.workspaceId, owner.token);

    const res = await call('patch', `${rulesPath(owner.workspaceId)}/${rule.id}`, agent.token, {
      enabled: false,
    });

    expect(res.status).toBe(403);
    expect((await prisma.rule.findFirstOrThrow()).enabled).toBe(true);
  });

  it('answers 404 for a missing rule, a malformed id and another workspace rule', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');
    const benRule = await createRule(ben.workspaceId, ben.token);
    const base = rulesPath(asha.workspaceId);

    expect(
      (await call('patch', `${base}/${MISSING_ID}`, asha.token, { enabled: false })).status,
    ).toBe(404);
    expect((await call('patch', `${base}/not-a-uuid`, asha.token, { enabled: false })).status).toBe(
      404,
    );
    expect(
      (await call('patch', `${base}/${benRule.id}`, asha.token, { enabled: false })).status,
    ).toBe(404);
    expect((await prisma.rule.findFirstOrThrow({ where: { id: benRule.id } })).enabled).toBe(true);
  });
});

describe('DELETE /workspaces/:workspaceId/rules/:ruleId', () => {
  it('deletes a rule', async () => {
    const owner = await signUp('Asha');
    const rule = await createRule(owner.workspaceId, owner.token);

    const res = await call('delete', `${rulesPath(owner.workspaceId)}/${rule.id}`, owner.token);

    expect(res.status).toBe(204);
    expect(await prisma.rule.count()).toBe(0);
  });

  it('forbids an AGENT', async () => {
    const owner = await signUp('Asha');
    const agent = await addMember('Eli', owner.workspaceId, 'AGENT');
    const rule = await createRule(owner.workspaceId, owner.token);

    const res = await call('delete', `${rulesPath(owner.workspaceId)}/${rule.id}`, agent.token);

    expect(res.status).toBe(403);
    expect(await prisma.rule.count()).toBe(1);
  });

  it('cannot delete another workspace rule, and answers 404 for a missing one', async () => {
    const asha = await signUp('Asha');
    const ben = await signUp('Ben');
    const benRule = await createRule(ben.workspaceId, ben.token);
    const base = rulesPath(asha.workspaceId);

    expect((await call('delete', `${base}/${benRule.id}`, asha.token)).status).toBe(404);
    expect((await call('delete', `${base}/${MISSING_ID}`, asha.token)).status).toBe(404);
    expect(await prisma.rule.count()).toBe(1);
  });
});
