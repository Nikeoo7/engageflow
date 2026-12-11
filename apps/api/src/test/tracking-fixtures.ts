import { randomUUID } from 'node:crypto';

/** Builders for the messages a widget sends, so tests read like the real protocol. */

export function pageViewEvent(path: string, id: string = randomUUID()) {
  return { id, type: 'page_view', sentAt: new Date().toISOString(), payload: { path } };
}

export function clickEvent(path: string, tag: string, label?: string) {
  return {
    id: randomUUID(),
    type: 'click',
    sentAt: new Date().toISOString(),
    payload: { path, tag, ...(label ? { label } : {}) },
  };
}

export function heartbeatEvent(idle: boolean) {
  return {
    id: randomUUID(),
    type: 'heartbeat',
    sentAt: new Date().toISOString(),
    payload: { idle },
  };
}

/** A new browser (anonymousId) on a new visit (sessionId). Reuse the object to reconnect as the same visit. */
export function newHandshake(publicKey: string) {
  return { publicKey, anonymousId: randomUUID(), sessionId: randomUUID() };
}
