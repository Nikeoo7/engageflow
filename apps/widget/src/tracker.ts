/** What the server answers to every event (see `ackSchema` in contracts). */
export type AckLike = { ok: true } | { ok: false; error?: { code?: string } };

export interface TrackerDeps {
  /** Sends one message and resolves with the server's answer. Rejects on timeout or a lost connection. */
  send(message: unknown): Promise<AckLike>;
  /** Drops the connection and opens it again, which also reopens the visit on the server. */
  reconnect(): void;
  close(): void;
  newId: () => string;
  now: () => Date;
  /** Must match HEARTBEAT_INTERVAL_MS in contracts (a test checks it). */
  heartbeatMs?: number;
  isIdle?: () => boolean;
  /** How many unsent page views and clicks to keep while offline. */
  maxQueue?: number;
}

/** Same as HEARTBEAT_INTERVAL_MS. Copied, not imported, so the widget bundle stays free of zod. */
export const DEFAULT_HEARTBEAT_MS = 15_000;
export const DEFAULT_MAX_QUEUE = 100;
/** How often "visit not found" may trigger a reconnect for one message before it is dropped. */
const MAX_RESUME_ATTEMPTS = 3;

interface Message {
  id: string;
  type: string;
  sentAt: string;
  payload: object;
}

/**
 * Turns "what happened on the page" into messages and makes sure they arrive.
 *
 * - Page views and clicks wait in an outbox until the server acknowledges them. They are sent
 *   in order, only while connected, and sent again after a failure. The server ignores repeats of
 *   the same id, so resending is always safe.
 * - Heartbeats are not queued: an old "I'm still here" is useless, so they only go while connected.
 * - If the server says the visit is unknown or ended, the widget reconnects, which reopens it.
 *
 * It knows nothing about the DOM or Socket.IO, so it is tested with a fake `send`.
 */
export class Tracker {
  private lastPath: string | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly outbox: Message[] = [];
  private connected = false;
  private flushing = false;
  private resumeAttempts = 0;
  private lastReportedIdle = false;

  constructor(private readonly deps: TrackerDeps) {}

  start(path: string): void {
    this.pageView(path);
    this.timer = setInterval(() => {
      this.heartbeat();
      void this.flush(); // also the retry timer for anything that failed earlier
    }, this.deps.heartbeatMs ?? DEFAULT_HEARTBEAT_MS);
  }

  /** The connection opened or closed. On open, everything waiting is sent. */
  setConnected(connected: boolean): void {
    this.connected = connected;
    if (connected) void this.flush();
  }

  /** Ignores a repeat of the current path, because some navigations fire two browser events. */
  pageView(path: string): void {
    if (path === this.lastPath) return;
    this.lastPath = path;
    this.enqueue('page_view', { path });
  }

  click(path: string, tag: string, label?: string): void {
    this.enqueue('click', { path, tag, ...(label ? { label } : {}) });
  }

  /** Tells the server whether the visitor is idle. Called every interval and on tab changes. */
  heartbeat(): void {
    const idle = this.deps.isIdle?.() ?? false;
    this.lastReportedIdle = idle;
    if (!this.connected) return;

    this.deps.send(this.build('heartbeat', { idle })).then(
      (ack) => {
        if (!ack.ok && ack.error?.code === 'NOT_FOUND') this.deps.reconnect();
      },
      () => undefined, // lost or timed out: the next heartbeat tries again
    );
  }

  /** The visitor did something. If the server still thinks they are idle, correct it at once. */
  onActivity(): void {
    if (this.lastReportedIdle) this.heartbeat();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.deps.close();
  }

  private enqueue(type: string, payload: object): void {
    this.outbox.push(this.build(type, payload));
    // While offline for a long time, keep the newest messages and forget the oldest.
    while (this.outbox.length > (this.deps.maxQueue ?? DEFAULT_MAX_QUEUE)) this.outbox.shift();
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (this.connected) {
        const message = this.outbox[0];
        if (!message) return;

        let ack: AckLike;
        try {
          ack = await this.deps.send(message);
        } catch {
          return; // timed out or the connection dropped: keep it and try again later
        }

        if (ack.ok) {
          this.resumeAttempts = 0;
          this.remove(message);
          continue;
        }

        const code = ack.error?.code;
        if (code === 'NOT_FOUND' && this.resumeAttempts < MAX_RESUME_ATTEMPTS) {
          this.resumeAttempts++;
          this.deps.reconnect(); // the message stays queued and goes out after reconnecting
          return;
        }
        if (code === 'RATE_LIMITED' || code === 'INTERNAL_ERROR') return; // try again later
        this.remove(message); // the server will never accept this message, so stop sending it
      }
    } finally {
      this.flushing = false;
    }
  }

  private remove(message: Message): void {
    const index = this.outbox.indexOf(message);
    if (index >= 0) this.outbox.splice(index, 1);
  }

  private build(type: string, payload: object): Message {
    return { id: this.deps.newId(), type, sentAt: this.deps.now().toISOString(), payload };
  }
}
