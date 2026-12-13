import { createApi } from '@reduxjs/toolkit/query/react';
import {
  authResponseSchema,
  liveVisitorsResponseSchema,
  membersResponseSchema,
  workspaceResponseSchema,
  type AuthResponse,
  type LiveVisitorsResponse,
  type LoginRequest,
  type MembersResponse,
  type RegisterRequest,
  type WorkspaceResponse,
} from '@engageflow/contracts';
import { credentialsReceived, sessionEnded } from '../features/auth/authSlice';
import { baseQueryWithReauth } from './baseQuery';

export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  endpoints: (build) => ({
    login: build.mutation<AuthResponse, LoginRequest>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      // Parsing with the shared contract means a changed API shape fails loudly here.
      transformResponse: (response: unknown) => authResponseSchema.parse(response),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          dispatch(credentialsReceived((await queryFulfilled).data));
        } catch {
          // The form shows the error from the mutation result.
        }
      },
    }),

    register: build.mutation<AuthResponse, RegisterRequest>({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
      transformResponse: (response: unknown) => authResponseSchema.parse(response),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          dispatch(credentialsReceived((await queryFulfilled).data));
        } catch {
          // The form shows the error from the mutation result.
        }
      },
    }),

    logout: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } finally {
          // Log out locally even if the request failed, e.g. when offline.
          dispatch(sessionEnded());
        }
      },
    }),

    getWorkspace: build.query<WorkspaceResponse, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}`,
      transformResponse: (response: unknown) => workspaceResponseSchema.parse(response),
    }),

    getLiveVisitors: build.query<LiveVisitorsResponse, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}/visitors/live`,
      transformResponse: (response: unknown) => liveVisitorsResponseSchema.parse(response),
    }),

    getMembers: build.query<MembersResponse, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}/members`,
      transformResponse: (response: unknown) => membersResponseSchema.parse(response),
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useGetWorkspaceQuery,
  useGetMembersQuery,
} = api;
