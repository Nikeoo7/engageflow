import type { Request, RequestHandler } from 'express';
import { AppError } from '../../shared/errors.js';
import type { TokenService } from './token-service.js';

export interface AuthContext {
  userId: string;
}

/** Requires `Authorization: Bearer <access token>` and puts the user id on `req.auth`. */
export function createRequireAuth(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      next(new AppError('UNAUTHENTICATED', 'Missing access token'));
      return;
    }
    tokens.verifyAccessToken(token).then(
      (userId) => {
        req.auth = { userId };
        next();
      },
      (err: unknown) => next(err),
    );
  };
}

/** Use inside handlers behind requireAuth; throws if the middleware was forgotten. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw new AppError('UNAUTHENTICATED', 'Not authenticated');
  return req.auth;
}
