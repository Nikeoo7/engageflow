import { describe, expect, it } from 'vitest';
import { hasAtLeastRole } from './roles.js';

describe('hasAtLeastRole', () => {
  it('lets a role do what its own level needs', () => {
    expect(hasAtLeastRole('AGENT', 'AGENT')).toBe(true);
    expect(hasAtLeastRole('ADMIN', 'ADMIN')).toBe(true);
    expect(hasAtLeastRole('OWNER', 'OWNER')).toBe(true);
  });

  it('lets higher roles do what lower roles can', () => {
    expect(hasAtLeastRole('OWNER', 'AGENT')).toBe(true);
    expect(hasAtLeastRole('ADMIN', 'AGENT')).toBe(true);
    expect(hasAtLeastRole('OWNER', 'ADMIN')).toBe(true);
  });

  it('stops lower roles from doing what higher roles can', () => {
    expect(hasAtLeastRole('AGENT', 'ADMIN')).toBe(false);
    expect(hasAtLeastRole('AGENT', 'OWNER')).toBe(false);
    expect(hasAtLeastRole('ADMIN', 'OWNER')).toBe(false);
  });
});
