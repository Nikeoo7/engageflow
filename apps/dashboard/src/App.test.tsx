import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import { createStore } from './app/store';
import { credentialsReceived, sessionEnded } from './features/auth/authSlice';

function renderAt(path: string) {
  const store = createStore();
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </Provider>,
  );
  return store;
}

beforeEach(() => {
  // Nothing in these tests should reach a real server; requests simply never finish.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => {})),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('routing', () => {
  it('shows a loading state while the session is being checked', () => {
    renderAt('/');

    expect(screen.getByRole('status')).toHaveTextContent(/checking your session/i);
  });

  it('sends a logged-out visitor to the login page', async () => {
    const store = renderAt('/');
    act(() => {
      store.dispatch(sessionEnded());
    });

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('sends a logged-in person away from the login page to the dashboard', async () => {
    const store = renderAt('/login');
    act(() => {
      store.dispatch(
        credentialsReceived({
          accessToken: 'token',
          user: { id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b', name: 'Asha', email: 'a@b.co' },
          memberships: [
            {
              workspaceId: '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
              workspaceName: 'Acme',
              role: 'OWNER',
            },
          ],
        }),
      );
    });

    expect(await screen.findByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Acme' })).toBeInTheDocument();
  });
});

describe('login form', () => {
  it('shows a message per field and makes no request when the form is empty', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = renderAt('/login');
    act(() => {
      store.dispatch(sessionEnded());
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('register form', () => {
  it('asks for a longer password', async () => {
    const store = renderAt('/register');
    act(() => {
      store.dispatch(sessionEnded());
    });

    await userEvent.type(await screen.findByLabelText('Your name'), 'Asha');
    await userEvent.type(screen.getByLabelText('Work email'), 'asha@example.com');
    await userEvent.type(screen.getByLabelText('Workspace name'), 'Acme');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create workspace' }));

    expect(await screen.findByText('Use between 12 and 128 characters')).toBeInTheDocument();
  });
});
