import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, stored: string): Promise<boolean>;
}

export interface ScryptCost {
  /** CPU/memory cost; must be a power of two. */
  N: number;
  r: number;
  p: number;
}

/** OWASP-recommended scrypt minimum: N=2^17, r=8, p=1 (about 128 MB per hash). */
export const DEFAULT_SCRYPT_COST: ScryptCost = { N: 2 ** 17, r: 8, p: 1 };

const SALT_BYTES = 16;
const KEY_BYTES = 64;

function derive(password: string, salt: Buffer, cost: ScryptCost): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_BYTES,
      // scrypt needs about 128 * N * r bytes; allow double so it never trips the limit.
      { N: cost.N, r: cost.r, p: cost.p, maxmem: 256 * cost.N * cost.r },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
}

/**
 * Passwords are stored as `scrypt$N$r$p$salt$hash` (salt and hash in base64).
 * Because the cost is stored with the hash, we can raise it later and old
 * hashes still verify.
 */
export function createScryptHasher(cost: ScryptCost = DEFAULT_SCRYPT_COST): PasswordHasher {
  return {
    async hash(password) {
      const salt = randomBytes(SALT_BYTES);
      const key = await derive(password, salt, cost);
      return [
        'scrypt',
        cost.N,
        cost.r,
        cost.p,
        salt.toString('base64'),
        key.toString('base64'),
      ].join('$');
    },

    async verify(password, stored) {
      const parts = stored.split('$');
      if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
      const [, n, r, p, saltB64, hashB64] = parts as [
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      const parsed: ScryptCost = { N: Number(n), r: Number(r), p: Number(p) };
      if (![parsed.N, parsed.r, parsed.p].every((v) => Number.isInteger(v) && v > 0)) return false;

      const expected = Buffer.from(hashB64, 'base64');
      if (expected.length !== KEY_BYTES) return false;

      try {
        const actual = await derive(password, Buffer.from(saltB64, 'base64'), parsed);
        // Constant-time comparison so timing does not reveal how many bytes matched.
        return timingSafeEqual(actual, expected);
      } catch {
        // Invalid parameters in a malformed hash make scrypt throw.
        return false;
      }
    },
  };
}
