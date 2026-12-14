import { describe, expect, it } from 'vitest';
import { pathMatches, ruleMatches, type VisitorSnapshot } from './rule-matcher.js';

const SINCE = '2026-12-14T10:00:00.000Z';
const at = (seconds: number) => new Date(new Date(SINCE).getTime() + seconds * 1000);

const visitor = (overrides: Partial<VisitorSnapshot> = {}): VisitorSnapshot => ({
  currentPath: '/pricing',
  currentPathSince: SINCE,
  idle: false,
  ...overrides,
});

const rule = { pathMatch: 'EXACT' as const, path: '/pricing', minSecondsOnPage: 30 };

describe('pathMatches', () => {
  it('matches the same page for EXACT, ignoring a trailing slash', () => {
    expect(pathMatches('EXACT', '/pricing', '/pricing')).toBe(true);
    expect(pathMatches('EXACT', '/pricing', '/pricing/')).toBe(true);
    expect(pathMatches('EXACT', '/pricing/', '/pricing')).toBe(true);
  });

  it('does not match another page for EXACT, nor a different case', () => {
    expect(pathMatches('EXACT', '/pricing', '/pricing/annual')).toBe(false);
    expect(pathMatches('EXACT', '/pricing', '/Pricing')).toBe(false);
  });

  it('matches the page and everything below it for PREFIX', () => {
    expect(pathMatches('PREFIX', '/products', '/products')).toBe(true);
    expect(pathMatches('PREFIX', '/products', '/products/lamps')).toBe(true);
    expect(pathMatches('PREFIX', '/products/', '/products/lamps/tall')).toBe(true);
  });

  it('ends a PREFIX match at a slash', () => {
    expect(pathMatches('PREFIX', '/products', '/products-old')).toBe(false);
    expect(pathMatches('PREFIX', '/products', '/product')).toBe(false);
  });

  it('matches every page for the PREFIX /', () => {
    expect(pathMatches('PREFIX', '/', '/')).toBe(true);
    expect(pathMatches('PREFIX', '/', '/anything/at/all')).toBe(true);
  });

  it('matches only the home page for EXACT /', () => {
    expect(pathMatches('EXACT', '/', '/')).toBe(true);
    expect(pathMatches('EXACT', '/', '/pricing')).toBe(false);
  });
});

describe('ruleMatches', () => {
  it('matches once the visitor has been on the page long enough', () => {
    expect(ruleMatches(rule, visitor(), at(29.9))).toBe(false);
    expect(ruleMatches(rule, visitor(), at(30))).toBe(true);
    expect(ruleMatches(rule, visitor(), at(300))).toBe(true);
  });

  it('matches straight away for a rule with zero seconds', () => {
    expect(ruleMatches({ ...rule, minSecondsOnPage: 0 }, visitor(), at(0))).toBe(true);
  });

  it('does not match another page', () => {
    expect(ruleMatches(rule, visitor({ currentPath: '/about' }), at(60))).toBe(false);
  });

  it('does not match an idle visitor', () => {
    expect(ruleMatches(rule, visitor({ idle: true }), at(60))).toBe(false);
  });

  it('does not match a visitor with no page yet', () => {
    expect(ruleMatches(rule, visitor({ currentPath: null }), at(60))).toBe(false);
    expect(ruleMatches(rule, visitor({ currentPathSince: null }), at(60))).toBe(false);
  });
});
