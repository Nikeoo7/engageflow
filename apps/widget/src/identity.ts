/** The small part of `Storage` the widget needs, so tests can pass a plain object. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const ANONYMOUS_ID_KEY = 'ef_anonymous_id';
export const SESSION_ID_KEY = 'ef_session_id';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reads an id from storage, or makes and saves a new one.
 * Storage can be missing or throw (private mode, blocked cookies). The widget must never break
 * the customer's page, so in that case the id simply lasts until the page is closed.
 */
export function getOrCreateId(
  store: KeyValueStore | undefined,
  key: string,
  newId: () => string,
): string {
  try {
    const saved = store?.getItem(key);
    if (saved && UUID.test(saved)) return saved;
    const created = newId();
    store?.setItem(key, created);
    return created;
  } catch {
    return newId();
  }
}

export interface Identity {
  /** Same browser, same visitor (kept in localStorage). */
  anonymousId: string;
  /** One per tab visit, kept across reloads of that tab (sessionStorage). */
  sessionId: string;
}

export function loadIdentity(
  stores: { local?: KeyValueStore | undefined; session?: KeyValueStore | undefined },
  newId: () => string,
): Identity {
  return {
    anonymousId: getOrCreateId(stores.local, ANONYMOUS_ID_KEY, newId),
    sessionId: getOrCreateId(stores.session, SESSION_ID_KEY, newId),
  };
}

/** What the server expects in the socket handshake (see `visitorHandshakeSchema`). */
export function buildHandshake(input: { publicKey: string; identity: Identity; referrer: string }) {
  return {
    publicKey: input.publicKey,
    anonymousId: input.identity.anonymousId,
    sessionId: input.identity.sessionId,
    ...(input.referrer ? { referrer: input.referrer.slice(0, 2048) } : {}),
  };
}
