import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ApiErrorResponse } from '@engageflow/contracts';
import { AppError } from '../errors.js';
import type { Logger } from '../../logger.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError('NOT_FOUND', `Route not found: ${req.method} ${req.path}`));
};

/** Errors thrown by express.json() carry a `type` string such as 'entity.parse.failed'. */
function bodyParserErrorType(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'type' in err) {
    const { type } = err as { type: unknown };
    return typeof type === 'string' ? type : undefined;
  }
  return undefined;
}

/** Turns anything that was thrown into an AppError the client can safely see. */
function normalize(err: unknown): { error: AppError; unexpected: boolean } {
  if (err instanceof AppError) {
    return { error: err, unexpected: false };
  }
  if (err instanceof ZodError) {
    const issues = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return {
      error: new AppError('VALIDATION_ERROR', 'Request validation failed', { issues }),
      unexpected: false,
    };
  }
  const bodyType = bodyParserErrorType(err);
  if (bodyType === 'entity.parse.failed') {
    return { error: new AppError('VALIDATION_ERROR', 'Malformed JSON body'), unexpected: false };
  }
  if (bodyType === 'entity.too.large') {
    return {
      error: new AppError('VALIDATION_ERROR', 'Request body is too large'),
      unexpected: false,
    };
  }
  // Unknown failure: never leak its message to the client.
  return { error: new AppError('INTERNAL_ERROR', 'Something went wrong'), unexpected: true };
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  // Express recognises an error handler by its four parameters, so `_next` must stay.
  return (err, _req, res, _next) => {
    const { error, unexpected } = normalize(err);
    if (unexpected) {
      logger.error({ err }, 'Unhandled error');
    }
    const body: ApiErrorResponse = {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    };
    res.status(error.status).json(body);
  };
}
