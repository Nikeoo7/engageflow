import { describe, expect, it } from 'vitest';
import { ruleActionSchema, ruleInputSchema, ruleUpdateSchema } from './rules.js';

const action = { type: 'show_message', title: 'Need help?', body: 'Talk to us about plans.' };

const rule = {
  name: 'Pricing nudge',
  pathMatch: 'EXACT',
  path: '/pricing',
  minSecondsOnPage: 30,
  action,
};

describe('ruleInputSchema', () => {
  it('accepts a valid rule and enables it by default', () => {
    const parsed = ruleInputSchema.parse(rule);

    expect(parsed.enabled).toBe(true);
    expect(parsed.minSecondsOnPage).toBe(30);
  });

  it('trims the text it keeps', () => {
    const parsed = ruleInputSchema.parse({ ...rule, name: '  Pricing nudge  ' });

    expect(parsed.name).toBe('Pricing nudge');
  });

  it('accepts zero seconds and the one-hour limit but nothing outside them', () => {
    expect(ruleInputSchema.safeParse({ ...rule, minSecondsOnPage: 0 }).success).toBe(true);
    expect(ruleInputSchema.safeParse({ ...rule, minSecondsOnPage: 3600 }).success).toBe(true);
    expect(ruleInputSchema.safeParse({ ...rule, minSecondsOnPage: 3601 }).success).toBe(false);
    expect(ruleInputSchema.safeParse({ ...rule, minSecondsOnPage: -1 }).success).toBe(false);
    expect(ruleInputSchema.safeParse({ ...rule, minSecondsOnPage: 1.5 }).success).toBe(false);
  });

  it('requires a path that starts with a slash', () => {
    expect(ruleInputSchema.safeParse({ ...rule, path: 'pricing' }).success).toBe(false);
    expect(ruleInputSchema.safeParse({ ...rule, path: '' }).success).toBe(false);
  });

  it('rejects an unknown match type and an empty name', () => {
    expect(ruleInputSchema.safeParse({ ...rule, pathMatch: 'REGEX' }).success).toBe(false);
    expect(ruleInputSchema.safeParse({ ...rule, name: '   ' }).success).toBe(false);
  });
});

describe('ruleActionSchema', () => {
  it('accepts a message with a button', () => {
    const parsed = ruleActionSchema.safeParse({
      ...action,
      button: { label: 'Chat now', url: 'https://example.com/plans' },
    });

    expect(parsed.success).toBe(true);
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com', 'not a url'])(
    'rejects the button address %s',
    (url) => {
      expect(ruleActionSchema.safeParse({ ...action, button: { label: 'Go', url } }).success).toBe(
        false,
      );
    },
  );

  it('rejects a button with only half its fields', () => {
    expect(ruleActionSchema.safeParse({ ...action, button: { label: 'Go' } }).success).toBe(false);
  });

  it('rejects an action type it does not know', () => {
    expect(ruleActionSchema.safeParse({ ...action, type: 'run_script' }).success).toBe(false);
  });

  it('limits the length of the text', () => {
    expect(ruleActionSchema.safeParse({ ...action, title: 'x'.repeat(81) }).success).toBe(false);
    expect(ruleActionSchema.safeParse({ ...action, body: 'x'.repeat(301) }).success).toBe(false);
  });
});

describe('ruleUpdateSchema', () => {
  it('accepts any single field', () => {
    expect(ruleUpdateSchema.safeParse({ name: 'Renamed' }).success).toBe(true);
    expect(ruleUpdateSchema.safeParse({ enabled: false }).success).toBe(true);
    expect(ruleUpdateSchema.safeParse({ minSecondsOnPage: 10 }).success).toBe(true);
  });

  it('does not add fields that were not sent (so a disabled rule stays disabled)', () => {
    expect(ruleUpdateSchema.parse({ name: 'Renamed' })).toEqual({ name: 'Renamed' });
  });

  it('rejects an empty change and a change that only holds unknown fields', () => {
    expect(ruleUpdateSchema.safeParse({}).success).toBe(false);
    expect(ruleUpdateSchema.safeParse({ colour: 'red' }).success).toBe(false);
  });

  it('applies the same checks as creating a rule', () => {
    expect(ruleUpdateSchema.safeParse({ path: 'pricing' }).success).toBe(false);
    expect(ruleUpdateSchema.safeParse({ minSecondsOnPage: 99999 }).success).toBe(false);
    expect(
      ruleUpdateSchema.safeParse({
        action: {
          type: 'show_message',
          title: 'a',
          body: 'b',
          button: { label: 'x', url: 'javascript:1' },
        },
      }).success,
    ).toBe(false);
  });
});
