import { publicKeySchema } from '@engageflow/contracts';
import { describe, expect, it } from 'vitest';
import { generatePublicKey } from './ids.js';

describe('generatePublicKey', () => {
  it('produces a key the shared contract accepts', () => {
    expect(publicKeySchema.safeParse(generatePublicKey()).success).toBe(true);
  });

  it('produces a different key every time', () => {
    expect(generatePublicKey()).not.toBe(generatePublicKey());
  });
});
