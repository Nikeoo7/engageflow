import { describe, expect, it } from 'vitest';
import { api } from '../api/api';
import { credentialsReceived, sessionEnded } from '../features/auth/authSlice';
import { createStore } from './store';

describe('store', () => {
  it('drops cached API data when the session ends', async () => {
    const store = createStore();
    store.dispatch(
      credentialsReceived({
        accessToken: 'token',
        user: { id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b', name: 'Asha', email: 'a@b.co' },
        memberships: [],
      }),
    );
    await store.dispatch(
      api.util.upsertQueryData('getWorkspace', 'workspace-1', {
        id: '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
        name: 'Acme',
        publicKey: `ef_${'a'.repeat(32)}`,
        role: 'OWNER',
        createdAt: '2026-12-10T10:00:00.000Z',
      }),
    );
    expect(Object.keys(store.getState().api.queries)).toHaveLength(1);

    store.dispatch(sessionEnded());

    expect(Object.keys(store.getState().api.queries)).toHaveLength(0);
    expect(store.getState().auth.status).toBe('anonymous');
    expect(store.getState().auth.accessToken).toBeNull();
  });
});
