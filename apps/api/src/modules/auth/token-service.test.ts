import { describe, expect, it } from 'vitest';
import { TokenService } from './token-service.js';

const SECRET = 'a-test-secret-that-is-at-least-32-chars-long';
const USER_ID = '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b';

describe('TokenService', () => {
  it('round-trips a user id', async () => {
    const tokens = new TokenService(SECRET);

    const token = await tokens.signAccessToken(USER_ID);

    expect(await tokens.verifyAccessToken(token)).toBe(USER_ID);
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await new TokenService('another-secret-that-is-also-32-chars!!').signAccessToken(
      USER_ID,
    );

    await expect(new TokenService(SECRET).verifyAccessToken(token)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('rejects an expired token', async () => {
    const tokens = new TokenService(SECRET, -10);

    const token = await tokens.signAccessToken(USER_ID);

    await expect(tokens.verifyAccessToken(token)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('rejects garbage', async () => {
    await expect(new TokenService(SECRET).verifyAccessToken('not.a.jwt')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });
});
