import { loginRequestSchema } from '@engageflow/contracts';
import { describe, expect, it } from 'vitest';
import { validateForm } from './validation';

const messages = { email: 'Enter a valid email address', password: 'Enter your password' };

describe('validateForm', () => {
  it('returns normalised data when the input is valid', () => {
    const result = validateForm(
      loginRequestSchema,
      { email: '  Asha@Example.com ', password: 'x' },
      messages,
    );

    expect(result).toEqual({ ok: true, data: { email: 'asha@example.com', password: 'x' } });
  });

  it('returns one friendly message per invalid field', () => {
    const result = validateForm(loginRequestSchema, { email: 'nope', password: '' }, messages);

    expect(result).toEqual({
      ok: false,
      errors: { email: messages.email, password: messages.password },
    });
  });
});
