import type { Rule } from '@engageflow/contracts';

/** How long a workspace's rules are reused before being read again. */
export const DEFAULT_RULES_TTL_MS = 5_000;

interface Entry {
  expiresAt: number;
  rules: Promise<Rule[]>;
}

/**
 * Remembers each workspace's enabled rules for a few seconds. Every live visitor is checked on every
 * heartbeat, and the rules almost never change, so this saves most of those database reads.
 * The price: a rule change takes up to the TTL to apply. It needs no signal from the API, so it keeps
 * working with several servers. A TTL of 0 turns the cache off (used in tests).
 */
export class RuleCache {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly load: (workspaceId: string) => Promise<Rule[]>,
    private readonly ttlMs: number = DEFAULT_RULES_TTL_MS,
    private readonly now: () => number = () => Date.now(),
  ) {}

  get(workspaceId: string): Promise<Rule[]> {
    const cached = this.entries.get(workspaceId);
    if (cached && cached.expiresAt > this.now()) return cached.rules;

    // Storing the promise (not the result) means simultaneous callers share one read.
    const entry: Entry = { expiresAt: this.now() + this.ttlMs, rules: this.load(workspaceId) };
    this.entries.set(workspaceId, entry);
    // A failed read must not be remembered, or the workspace would have no rules for the whole TTL.
    entry.rules.catch(() => {
      if (this.entries.get(workspaceId) === entry) this.entries.delete(workspaceId);
    });
    return entry.rules;
  }
}
