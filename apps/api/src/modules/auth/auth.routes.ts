import { Router, type RequestHandler } from 'express';
import {
  authResponseSchema,
  loginRequestSchema,
  meResponseSchema,
  registerRequestSchema,
} from '@engageflow/contracts';
import { createRequireAuth, getAuth } from './auth.middleware.js';
import type { AuthService } from './auth.service.js';
import type { TokenService } from './token-service.js';

/** Auth responses contain tokens and personal data, so no cache may store them. */
const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createAuthRouter(service: AuthService, tokens: TokenService): Router {
  const router = Router();
  const requireAuth = createRequireAuth(tokens);
  router.use(noStore);

  // Express 5 forwards rejected promises from async handlers to the error handler.
  router.post('/register', async (req, res) => {
    const input = registerRequestSchema.parse(req.body);
    const result = await service.register(input);
    res.status(201).json(authResponseSchema.parse(result));
  });

  router.post('/login', async (req, res) => {
    const input = loginRequestSchema.parse(req.body);
    const result = await service.login(input);
    res.json(authResponseSchema.parse(result));
  });

  router.get('/me', requireAuth, async (req, res) => {
    const result = await service.getProfile(getAuth(req).userId);
    res.json(meResponseSchema.parse(result));
  });

  return router;
}
