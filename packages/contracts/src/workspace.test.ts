import { describe, expect, it } from 'vitest';
import { membersResponseSchema, workspaceResponseSchema } from './workspace.js';

const ID = '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b';
const KEY = `ef_${'a'.repeat(32)}`;

describe('workspaceResponseSchema', () => {
  it('accepts a valid workspace', () => {
    const parsed = workspaceResponseSchema.safeParse({
      id: ID,
      name: 'Acme',
      publicKey: KEY,
      role: 'OWNER',
      createdAt: '2026-12-10T10:00:00.000Z',
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects a malformed public key', () => {
    const parsed = workspaceResponseSchema.safeParse({
      id: ID,
      name: 'Acme',
      publicKey: 'not-a-key',
      role: 'OWNER',
      createdAt: '2026-12-10T10:00:00.000Z',
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects an unknown role', () => {
    const parsed = workspaceResponseSchema.safeParse({
      id: ID,
      name: 'Acme',
      publicKey: KEY,
      role: 'SUPERUSER',
      createdAt: '2026-12-10T10:00:00.000Z',
    });
    expect(parsed.success).toBe(false);
  });
});

describe('membersResponseSchema', () => {
  it('accepts a list of members', () => {
    const parsed = membersResponseSchema.safeParse({
      members: [{ userId: ID, name: 'Asha', email: 'asha@example.com', role: 'ADMIN' }],
    });
    expect(parsed.success).toBe(true);
  });
});
