import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AuthResponse, AuthUser, Membership } from '@engageflow/contracts';

/** `unknown` only exists at startup, while we ask the API whether the browser is still logged in. */
export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';

export interface AuthState {
  status: AuthStatus;
  /** Kept in memory only. Never written to localStorage or sessionStorage. */
  accessToken: string | null;
  user: AuthUser | null;
  memberships: Membership[];
}

const initialState: AuthState = {
  status: 'unknown',
  accessToken: null,
  user: null,
  memberships: [],
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    credentialsReceived(_state, action: PayloadAction<AuthResponse>): AuthState {
      const { accessToken, user, memberships } = action.payload;
      return { status: 'authenticated', accessToken, user, memberships };
    },
    sessionEnded(): AuthState {
      return { ...initialState, status: 'anonymous' };
    },
  },
});

export const { credentialsReceived, sessionEnded } = authSlice.actions;
export default authSlice.reducer;
