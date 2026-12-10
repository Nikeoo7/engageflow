import {
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import type { RootState } from '../app/store';
import { API_URL } from '../config';
import { isTokenExpired } from '../lib/token';
import { refreshSession } from './session';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  credentials: 'include',
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.accessToken;
    if (token) headers.set('authorization', `Bearer ${token}`);
    return headers;
  },
});

const isAuthRoute = (args: string | FetchArgs): boolean =>
  (typeof args === 'string' ? args : args.url).startsWith('/auth/');

const sessionExpired: { error: FetchBaseQueryError } = {
  error: { status: 401, data: { error: { code: 'UNAUTHENTICATED', message: 'Session expired' } } },
};

/**
 * Wraps every API call with the token handling:
 * 1. If the access token is (nearly) expired, refresh it first.
 * 2. If the API still answers 401, refresh once and retry the call once.
 * /auth/* calls are left alone: a 401 from /auth/login means "wrong password", not "expired".
 */
export const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  if (!isAuthRoute(args)) {
    const token = (api.getState() as RootState).auth.accessToken;
    if (token && isTokenExpired(token) && !(await refreshSession(api.dispatch))) {
      return sessionExpired;
    }
  }

  let result = await rawBaseQuery(args, api, extraOptions);

  if (result.error?.status === 401 && !isAuthRoute(args)) {
    if (await refreshSession(api.dispatch)) {
      result = await rawBaseQuery(args, api, extraOptions);
    }
  }
  return result;
};
