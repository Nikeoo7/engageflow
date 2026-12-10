import { describe, expect, it } from 'vitest';
import type { AuthResponse } from '@engageflow/contracts';
import reducer, { credentialsReceived, sessionEnded } from './authSlice';

const response: AuthResponse = {
  accessToken: 'token',
  user: { id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b', name: 'Asha', email: 'asha@example.com' },
  memberships: [
    {
      workspaceId: '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
      workspaceName: 'Acme',
      role: 'OWNER',
    },
  ],
};

describe('authSlice', () => {
  it('starts as unknown with no token', () => {
    expect(reducer(undefined, { type: 'init' })).toEqual({
      status: 'unknown',
      accessToken: null,
      user: null,
      memberships: [],
    });
  });

  it('stores the session when credentials arrive', () => {
    const state = reducer(undefined, credentialsReceived(response));

    expect(state.status).toBe('authenticated');
    expect(state.accessToken).toBe('token');
    expect(state.user?.name).toBe('Asha');
    expect(state.memberships).toHaveLength(1);
  });

  it('clears everything when the session ends', () => {
    const loggedIn = reducer(undefined, credentialsReceived(response));

    expect(reducer(loggedIn, sessionEnded())).toEqual({
      status: 'anonymous',
      accessToken: null,
      user: null,
      memberships: [],
    });
  });
});
