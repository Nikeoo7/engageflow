import { SignJWT, jwtVerify } from 'jose';
import { AppError } from '../../shared/errors.js';

const ISSUER = 'engageflow-api';
const AUDIENCE = 'engageflow-clients';
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/**
 * Creates and checks short-lived access tokens (JWT, HS256).
 * The token only says who the user is. Roles are looked up per workspace in the
 * database, so a role change takes effect immediately.
 */
export class TokenService {
  private readonly key: Uint8Array;

  constructor(
    secret: string,
    private readonly ttlSeconds: number = ACCESS_TOKEN_TTL_SECONDS,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async signAccessToken(userId: string): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(now)
      .setExpirationTime(now + this.ttlSeconds)
      .sign(this.key);
  }

  /** Returns the user id, or throws a 401 for anything wrong with the token. */
  async verifyAccessToken(token: string): Promise<string> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ['HS256'],
      });
      if (!payload.sub) throw new Error('missing subject');
      return payload.sub;
    } catch {
      throw new AppError('UNAUTHENTICATED', 'Invalid or expired access token');
    }
  }
}
