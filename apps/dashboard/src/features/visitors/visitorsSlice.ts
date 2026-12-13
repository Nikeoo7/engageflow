import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { LiveVisitor } from '@engageflow/contracts';
import type { RootState } from '../../app/store';

/**
 * - connecting: opening the socket or loading the first list
 * - live: the list is loaded and updates are arriving
 * - offline: the connection dropped; the last list stays on screen while it reconnects
 * - error: the server refused the connection, or the list could not be loaded
 */
export type ConnectionStatus = 'connecting' | 'live' | 'offline' | 'error';

export interface VisitorsState {
  connection: ConnectionStatus;
  /** Keyed by session id, so an update replaces the old row instead of adding another. */
  bySessionId: Record<string, LiveVisitor>;
}

const initialState: VisitorsState = { connection: 'connecting', bySessionId: {} };

const visitorsSlice = createSlice({
  name: 'visitors',
  initialState,
  reducers: {
    /** The full list from the API. Replaces everything, so anyone who left meanwhile disappears. */
    snapshotReceived(state, action: PayloadAction<LiveVisitor[]>) {
      state.bySessionId = Object.fromEntries(action.payload.map((v) => [v.sessionId, v]));
    },
    visitorUpdated(state, action: PayloadAction<LiveVisitor>) {
      state.bySessionId[action.payload.sessionId] = action.payload;
    },
    visitorLeft(state, action: PayloadAction<string>) {
      delete state.bySessionId[action.payload];
    },
    connectionChanged(state, action: PayloadAction<ConnectionStatus>) {
      state.connection = action.payload;
    },
    /** Used when leaving the page or switching workspace, so old visitors never flash up. */
    cleared: () => initialState,
  },
});

export const { snapshotReceived, visitorUpdated, visitorLeft, connectionChanged, cleared } =
  visitorsSlice.actions;
export default visitorsSlice.reducer;

/** Newest arrivals first, which keeps rows from jumping around as visitors move. */
export const selectVisitors = createSelector(
  (state: RootState) => state.visitors.bySessionId,
  (bySessionId) =>
    Object.values(bySessionId).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
);
