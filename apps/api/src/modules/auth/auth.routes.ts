import { Router, type RequestHandler } from 'express';
import {
  authResponseSchema,
  loginRequestSchema,
  meResponseSchema,
  registerRequestSchema,
} from '@engageflow/contracts';
import { AppError } from '../../shared/errors.js';
import { requireAllowedOrigin } from '../../shared/http/allowed-origin.js';
import { createRateLimiter } from '../../shared/http/rate-limit.js';
import { createRequireAuth, getAuth } from './auth.middleware.js';
import type { AuthRateLimits } from './auth.rate-limits.js';
import type { AuthService } from './auth.service.js';
import type { RefreshCookie } from './refresh-cookie.js';
import type { TokenService } from './token-service.js';

/** Auth responses contain tokens and personal data, so no cache may store them. */
const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createAuthRouter(
  service: AuthService,
  tokens: TokenService,
  cookie: RefreshCookie,
  allowedOrigins: readonly string[],
  rateLimits: AuthRateLimits,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(tokens);
  router.use(noStore);
  // Browsers from other sites must not be able to trigger login, refresh or logout.
  router.use(requireAllowedOrigin(allowedOrigins));

  // Express 5 forwards rejected promises from async handlers to the error handler.
  router.post('/register', createRateLimiter(rateLimits.register), async (req, res) => {
    const input = registerRequestSchema.parse(req.body);
    const { auth, refreshToken } = await service.register(input);
    cookie.set(res, refreshToken);
    res.status(201).json(authResponseSchema.parse(auth));
  });

  router.post('/login', createRateLimiter(rateLimits.login), async (req, res) => {
    const input = loginRequestSchema.parse(req.body);
    const { auth, refreshToken } = await service.login(input);
    cookie.set(res, refreshToken);
    res.json(authResponseSchema.parse(auth));
  });

  router.post('/refresh', createRateLimiter(rateLimits.refresh), async (req, res) => {
    const rawToken = cookie.read(req);
    if (!rawToken) throw new AppError('UNAUTHENTICATED', 'Missing refresh token');
    try {
      const { auth, refreshToken } = await service.refresh(rawToken);
      cookie.set(res, refreshToken);
      res.json(authResponseSchema.parse(auth));
    } catch (err) {
      // A rejected token is useless, so remove it from the browser.
      cookie.clear(res);
      throw err;
    }
  });

  router.post('/logout', async (req, res) => {
    await service.logout(cookie.read(req));
    cookie.clear(res);
    res.status(204).end();
  });

  router.get('/me', requireAuth, async (req, res) => {
    const result = await service.getProfile(getAuth(req).userId);
    res.json(meResponseSchema.parse(result));
  });

  return router;
}
