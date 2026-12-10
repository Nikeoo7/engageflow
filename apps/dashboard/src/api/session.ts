import type { Dispatch } from '@reduxjs/toolkit';
import { authResponseSchema } from '@engageflow/contracts';
import { credentialsReceived, sessionEnded } from '../features/auth/authSlice';
import { API_URL } from '../config';

let inFlight: Promise<boolean> | null = null;

async function requestNewSession(dispatch: Dispatch): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include', // send the httpOnly refresh cookie
    });
    if (response.ok) {
      dispatch(credentialsReceived(authResponseSchema.parse(await response.json())));
      return true;
    }
  } catch {
    // Network failure or an unexpected response body: treat the user as logged out.
  }
  dispatch(sessionEnded());
  return false;
}

/**
 * Asks the API for a new access token using the refresh cookie. Returns true on success.
 *
 * All callers share ONE request at a time. Refresh tokens are single-use: if two requests
 * sent the same cookie, the second would look like a stolen token and the server would end
 * the whole login. This happens easily (several API calls fail together after the access
 * token expires, or React renders twice in development).
 */
export function refreshSession(dispatch: Dispatch): Promise<boolean> {
  inFlight ??= requestNewSession(dispatch).finally(() => {
    inFlight = null;
  });
  return inFlight;
}
