import { randomBytes } from 'node:crypto';

/**
 * A workspace's public key, like `ef_3a9f...` (16 random bytes in hex). It goes into the
 * tracking snippet on the customer's website, so it identifies a workspace but grants nothing.
 */
export function generatePublicKey(): string {
  return `ef_${randomBytes(16).toString('hex')}`;
}
