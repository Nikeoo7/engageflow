import { describe, expect, it } from 'vitest';
import { createScryptHasher } from './password-hasher.js';

// A cheap cost keeps the tests fast; production uses the default.
const hasher = createScryptHasher({ N: 1024, r: 8, p: 1 });

describe('scrypt password hasher', () => {
  it('verifies the correct password', async () => {
    const stored = await hasher.hash('correct horse battery');

    expect(await hasher.verify('correct horse battery', stored)).toBe(true);
  });

  it('rejects a wrong password', async () => {
    const stored = await hasher.hash('correct horse battery');

    expect(await hasher.verify('wrong horse battery', stored)).toBe(false);
  });

  it('produces a different hash each time because the salt is random', async () => {
    const [a, b] = await Promise.all([
      hasher.hash('same password!'),
      hasher.hash('same password!'),
    ]);

    expect(a).not.toBe(b);
  });

  it('stores the algorithm and cost inside the hash', async () => {
    const stored = await hasher.hash('correct horse battery');

    expect(stored.startsWith('scrypt$1024$8$1$')).toBe(true);
  });

  it('returns false for malformed stored values instead of throwing', async () => {
    expect(await hasher.verify('x', 'not-a-hash')).toBe(false);
    expect(await hasher.verify('x', 'scrypt$0$0$0$AAAA$AAAA')).toBe(false);
    expect(await hasher.verify('x', 'scrypt$1024$8$1$AAAA$AAAA')).toBe(false);
  });
});
