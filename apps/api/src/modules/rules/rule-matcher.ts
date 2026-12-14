import type { Rule } from '@engageflow/contracts';

/** What the matcher needs to know about a visitor right now. */
export interface VisitorSnapshot {
  currentPath: string | null;
  /** When they arrived on `currentPath` (ISO time). */
  currentPathSince: string | null;
  idle: boolean;
}

/** `/pricing/` and `/pricing` are the same page. The root `/` stays as it is. */
function normalize(path: string): string {
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

/**
 * - EXACT: the same page.
 * - PREFIX: that page and everything below it. `/products` matches `/products` and
 *   `/products/lamps`, but not `/products-old`, because the match must end at a `/`.
 * Paths are compared as they are (URL paths are case-sensitive).
 */
export function pathMatches(
  match: Rule['pathMatch'],
  rulePath: string,
  visitorPath: string,
): boolean {
  const wanted = normalize(rulePath);
  const actual = normalize(visitorPath);
  if (match === 'EXACT') return actual === wanted;
  return actual === wanted || actual.startsWith(wanted === '/' ? '/' : `${wanted}/`);
}

/**
 * Does this rule apply to this visitor at this moment? A pure function: no database, no clock of
 * its own. An idle visitor never matches: they are not looking at the page, so a message would just
 * be waiting for them (and the time they were away would count as time on the page).
 */
export function ruleMatches(
  rule: Pick<Rule, 'pathMatch' | 'path' | 'minSecondsOnPage'>,
  visitor: VisitorSnapshot,
  now: Date,
): boolean {
  if (visitor.idle) return false;
  if (visitor.currentPath === null || visitor.currentPathSince === null) return false;
  if (!pathMatches(rule.pathMatch, rule.path, visitor.currentPath)) return false;

  const secondsOnPage = (now.getTime() - new Date(visitor.currentPathSince).getTime()) / 1000;
  return secondsOnPage >= rule.minSecondsOnPage;
}
