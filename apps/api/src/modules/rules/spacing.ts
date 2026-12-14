import type { Intervention } from '@engageflow/contracts';

export interface SpacingConfig {
  /** No new message to the same visitor sooner than this after the previous one. */
  minGapMs: number;
  /** A message nobody has answered blocks the next one only for this long. */
  openPopupMaxMs: number;
}

export const DEFAULT_SPACING: SpacingConfig = {
  minGapMs: 60_000,
  openPopupMaxMs: 5 * 60_000,
};

/**
 * May the visitor be shown another message now, given the latest one they were sent (in any tab)?
 * - Never within the minimum gap, so messages do not arrive in a burst.
 * - Not while the previous message is still open (shown, but neither clicked nor dismissed).
 *   That only holds for a while: a visitor who ignores a popup for minutes, or whose tab closed,
 *   must not block every future message.
 * A message the widget never reported as shown does not count as open. It may never have appeared.
 */
export function maySendAnother(
  latest: Intervention | null,
  now: Date,
  config: SpacingConfig = DEFAULT_SPACING,
): boolean {
  if (!latest) return true;

  const ageMs = now.getTime() - new Date(latest.createdAt).getTime();
  if (ageMs < config.minGapMs) return false;

  const isOpen =
    latest.shownAt !== null && latest.clickedAt === null && latest.dismissedAt === null;
  return !(isOpen && ageMs < config.openPopupMaxMs);
}
