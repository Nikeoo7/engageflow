import { z } from 'zod';
import { defineEvent } from './realtime.js';

/** How often the widget says "I'm still here". */
export const HEARTBEAT_INTERVAL_MS = 15_000;
/** No mouse, key or scroll activity for this long means the visitor is idle. */
export const IDLE_AFTER_MS = 30_000;
/** A visitor with no heartbeat for this long counts as gone (three missed heartbeats). */
export const PRESENCE_TIMEOUT_MS = 45_000;

/**
 * Identifies a workspace to the widget. It is public (it sits in the page source of the
 * customer's website), so it can only identify, never read or authorise anything.
 */
export const publicKeySchema = z.string().regex(/^ef_[0-9a-f]{32}$/);

const pathSchema = z.string().min(1).max(2048).startsWith('/');

/** Sent once when the widget opens its socket connection. */
export const visitorHandshakeSchema = z.object({
  publicKey: publicKeySchema,
  /** Random id kept in the browser's localStorage: the same browser is the same visitor. */
  anonymousId: z.uuid(),
  /** Random id kept in sessionStorage: one per browser tab visit. */
  sessionId: z.uuid(),
  referrer: z.string().max(2048).optional(),
});
export type VisitorHandshake = z.infer<typeof visitorHandshakeSchema>;

// Events sent from the widget to the server (see defineEvent for the shared envelope).

export const pageViewEventSchema = defineEvent('page_view', z.object({ path: pathSchema }));

export const clickEventSchema = defineEvent(
  'click',
  z.object({
    path: pathSchema,
    tag: z.string().min(1).max(30),
    /** Short visible text of the clicked element. Never the content of an input. */
    label: z.string().max(100).optional(),
  }),
);

export const heartbeatEventSchema = defineEvent('heartbeat', z.object({ idle: z.boolean() }));

export const trackerEventSchema = z.discriminatedUnion('type', [
  pageViewEventSchema,
  clickEventSchema,
  heartbeatEventSchema,
]);
export type TrackerEvent = z.infer<typeof trackerEventSchema>;

// What the dashboard sees.

/** One visitor who is on the site right now. */
export const liveVisitorSchema = z.object({
  /** The server's id for this visit (not the id the browser generated). */
  sessionId: z.uuid(),
  visitorId: z.uuid(),
  currentPath: z.string().nullable(),
  currentPathSince: z.iso.datetime().nullable(),
  idle: z.boolean(),
  startedAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  userAgent: z.string().nullable(),
  referrer: z.string().nullable(),
});
export type LiveVisitor = z.infer<typeof liveVisitorSchema>;

/** Response of GET /workspaces/:workspaceId/visitors/live. */
export const liveVisitorsResponseSchema = z.object({ visitors: z.array(liveVisitorSchema) });
export type LiveVisitorsResponse = z.infer<typeof liveVisitorsResponseSchema>;

// Events pushed from the server to dashboards.

export const visitorUpdatedEventSchema = defineEvent('visitor.updated', liveVisitorSchema);
export const visitorLeftEventSchema = defineEvent(
  'visitor.left',
  z.object({ sessionId: z.uuid() }),
);

// The dashboard's side of the real-time connection (namespace `/agent`).

/** What the dashboard sends when it opens its socket. */
export const agentHandshakeSchema = z.object({
  /** The same short-lived access token used for REST calls. */
  accessToken: z.string().min(1),
  /** The workspace whose visitors this dashboard wants to watch. */
  workspaceId: z.uuid(),
});
export type AgentHandshake = z.infer<typeof agentHandshakeSchema>;
