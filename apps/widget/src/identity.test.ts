import { visitorHandshakeSchema } from '@engageflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  ANONYMOUS_ID_KEY,
  buildHandshake,
  getOrCreateId,
  loadIdentity,
  type KeyValueStore,
} from './identity.js';

const ID_A = '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b';
const ID_B = '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

const throwingStore: KeyValueStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('getOrCreateId', () => {
  it('creates an id and saves it', () => {
    const store = memoryStore();

    expect(getOrCreateId(store, ANONYMOUS_ID_KEY, () => ID_A)).toBe(ID_A);
    expect(store.getItem(ANONYMOUS_ID_KEY)).toBe(ID_A);
  });

  it('reuses a saved id', () => {
    const store = memoryStore({ [ANONYMOUS_ID_KEY]: ID_A });

    expect(getOrCreateId(store, ANONYMOUS_ID_KEY, () => ID_B)).toBe(ID_A);
  });

  it('replaces a saved value that is not a uuid', () => {
    const store = memoryStore({ [ANONYMOUS_ID_KEY]: 'garbage' });

    expect(getOrCreateId(store, ANONYMOUS_ID_KEY, () => ID_B)).toBe(ID_B);
  });

  it('still works when storage is missing or throws', () => {
    expect(getOrCreateId(undefined, ANONYMOUS_ID_KEY, () => ID_A)).toBe(ID_A);
    expect(getOrCreateId(throwingStore, ANONYMOUS_ID_KEY, () => ID_A)).toBe(ID_A);
  });
});

describe('buildHandshake', () => {
  it('matches what the server accepts', () => {
    const identity = loadIdentity({ local: memoryStore(), session: memoryStore() }, () => ID_A);

    const handshake = buildHandshake({
      publicKey: `ef_${'a'.repeat(32)}`,
      identity,
      referrer: 'https://example.com/from',
    });

    expect(visitorHandshakeSchema.safeParse(handshake).success).toBe(true);
  });

  it('leaves out an empty referrer', () => {
    const identity = { anonymousId: ID_A, sessionId: ID_B };

    expect(buildHandshake({ publicKey: 'k', identity, referrer: '' })).not.toHaveProperty(
      'referrer',
    );
  });
});
