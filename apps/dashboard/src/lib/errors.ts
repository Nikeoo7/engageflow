import { apiErrorResponseSchema } from '@engageflow/contracts';

/** Turns an RTK Query error into a sentence the user can act on. */
export function getErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const parsed = apiErrorResponseSchema.safeParse((error as { data?: unknown }).data);
    if (parsed.success) return parsed.data.error.message;
    if ((error as { status: unknown }).status === 'FETCH_ERROR') {
      return 'Cannot reach the server. Check your connection and try again.';
    }
  }
  return 'Something went wrong. Please try again.';
}
