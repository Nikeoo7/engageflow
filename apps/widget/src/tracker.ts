/** The part of a Socket.IO client the tracker uses. */
export interface TrackerSocket {
  emit(name: 'event', message: unknown): unknown;
  disconnect(): unknown;
}

export interface TrackerDeps {
  socket: TrackerSocket;
  newId: () => string;
  now: () => Date;
  /** Must match HEARTBEAT_INTERVAL_MS in contracts (a test checks it). */
  heartbeatMs?: number;
  isIdle?: () => boolean;
}

/** Same as HEARTBEAT_INTERVAL_MS. Copied, not imported, so the widget bundle stays free of zod. */
export const DEFAULT_HEARTBEAT_MS = 15_000;

/**
 * Turns "what happened on the page" into the messages the server expects.
 * It knows nothing about the DOM or the network, so it is tested with a fake socket.
 * (Socket.IO holds messages while the connection is down and sends them on reconnect.)
 */
export class Tracker {
  private lastPath: string | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly deps: TrackerDeps) {}

  start(path: string): void {
    this.pageView(path);
    this.timer = setInterval(() => this.heartbeat(), this.deps.heartbeatMs ?? DEFAULT_HEARTBEAT_MS);
  }

  /** Ignores a repeat of the current path, because some navigations fire two browser events. */
  pageView(path: string): void {
    if (path === this.lastPath) return;
    this.lastPath = path;
    this.send('page_view', { path });
  }

  click(path: string, tag: string, label?: string): void {
    this.send('click', { path, tag, ...(label ? { label } : {}) });
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.deps.socket.disconnect();
  }

  private heartbeat(): void {
    this.send('heartbeat', { idle: this.deps.isIdle?.() ?? false });
  }

  private send(type: string, payload: object): void {
    this.deps.socket.emit('event', {
      id: this.deps.newId(),
      type,
      sentAt: this.deps.now().toISOString(),
      payload,
    });
  }
}
