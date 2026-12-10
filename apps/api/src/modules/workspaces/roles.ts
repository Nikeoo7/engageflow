import type { Role } from '@engageflow/contracts';

const rank: Record<Role, number> = { AGENT: 1, ADMIN: 2, OWNER: 3 };

/** Roles are ordered, so "ADMIN or above" is a simple comparison. */
export function hasAtLeastRole(actual: Role, required: Role): boolean {
  return rank[actual] >= rank[required];
}
