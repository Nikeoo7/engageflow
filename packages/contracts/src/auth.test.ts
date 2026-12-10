import { describe, expect, it } from 'vitest';
import { authResponseSchema, loginRequestSchema, registerRequestSchema } from './auth.js';

const validRegister = {
  name: 'Asha',
  email: 'asha@example.com',
  password: 'correct horse battery',
  workspaceName: 'Acme',
};

describe('registerRequestSchema', () => {
  it('accepts a valid request', () => {
    expect(registerRequestSchema.parse(validRegister)).toEqual(validRegister);
  });

  it('lower-cases and trims the email', () => {
    const parsed = registerRequestSchema.parse({ ...validRegister, email: '  Asha@Example.COM ' });
    expect(parsed.email).toBe('asha@example.com');
  });

  it('rejects a password shorter than 12 characters', () => {
    expect(registerRequestSchema.safeParse({ ...validRegister, password: 'short' }).success).toBe(
      false,
    );
  });

  it('rejects a password longer than 128 characters', () => {
    const password = 'a'.repeat(129);
    expect(registerRequestSchema.safeParse({ ...validRegister, password }).success).toBe(false);
  });

  it('rejects an invalid email', () => {
    expect(registerRequestSchema.safeParse({ ...validRegister, email: 'nope' }).success).toBe(
      false,
    );
  });

  it('rejects a blank workspace name', () => {
    expect(
      registerRequestSchema.safeParse({ ...validRegister, workspaceName: '   ' }).success,
    ).toBe(false);
  });
});

describe('loginRequestSchema', () => {
  it('does not enforce the minimum length, so old accounts can still log in', () => {
    expect(loginRequestSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
});

describe('authResponseSchema', () => {
  it('requires an access token', () => {
    const base = {
      user: { id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b', name: 'Asha', email: 'a@b.co' },
      memberships: [],
    };
    expect(authResponseSchema.safeParse(base).success).toBe(false);
    expect(authResponseSchema.safeParse({ ...base, accessToken: 't' }).success).toBe(true);
  });
});
