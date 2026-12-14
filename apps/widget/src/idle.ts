export interface IdleMonitorDeps {
  now: () => number;
  /** Must match IDLE_AFTER_MS in contracts (a test checks it). */
  idleAfterMs?: number;
  isHidden?: () => boolean;
}

/** Same as IDLE_AFTER_MS. Copied, not imported, so the widget bundle stays free of zod. */
export const DEFAULT_IDLE_AFTER_MS = 30_000;

/**
 * Decides whether the visitor is idle: no activity for a while, or the tab is hidden.
 * It only compares times, so the browser glue calls `activity()` on mouse, key and scroll events
 * and nothing here needs a DOM.
 */
export class IdleMonitor {
  private lastActivity: number;

  constructor(private readonly deps: IdleMonitorDeps) {
    this.lastActivity = deps.now();
  }

  activity(): void {
    this.lastActivity = this.deps.now();
  }

  isIdle(): boolean {
    if (this.deps.isHidden?.()) return true;
    return this.deps.now() - this.lastActivity >= (this.deps.idleAfterMs ?? DEFAULT_IDLE_AFTER_MS);
  }
}
