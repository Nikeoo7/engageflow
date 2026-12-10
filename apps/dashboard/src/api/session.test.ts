import { afterEach, describe, expect, it, vi } from 'vitest';
import { credentialsReceived, sessionEnded } from '../features/auth/authSlice';
import { refreshSession } from './session';

const authBody = {
  accessToken: 'new-token',
  user: { id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b', name: 'Asha', email: 'asha@example.com' },
  memberships: [],
};

function okResponse(): Response {
  return new Response(JSON.stringify(authBody), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('refreshSession', () => {
  it('shares one request between simultaneous callers', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(okResponse()));
    vi.stubGlobal('fetch', fetchMock);
    const dispatch = vi.fn();

    const results = await Promise.all([
      refreshSession(dispatch),
      refreshSession(dispatch),
      refreshSession(dispatch),
    ]);

    expect(results).toEqual([true, true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(credentialsReceived(authBody));
  });

  it('sends the cookie with the request', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(okResponse()));
    vi.stubGlobal('fetch', fetchMock);

    await refreshSession(vi.fn());

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
  });

  it('allows a new request once the previous one has finished', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(okResponse()));
    vi.stubGlobal('fetch', fetchMock);

    await refreshSession(vi.fn());
    await refreshSession(vi.fn());

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ends the session when the API answers 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 401 }))),
    );
    const dispatch = vi.fn();

    expect(await refreshSession(dispatch)).toBe(false);
    expect(dispatch).toHaveBeenCalledWith(sessionEnded());
  });

  it('ends the session on a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    const dispatch = vi.fn();

    expect(await refreshSession(dispatch)).toBe(false);
    expect(dispatch).toHaveBeenCalledWith(sessionEnded());
  });
});
