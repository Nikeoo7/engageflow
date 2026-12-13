import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit';
import { api } from '../api/api';
import authReducer, { sessionEnded } from '../features/auth/authSlice';
import visitorsReducer from '../features/visitors/visitorsSlice';

const appReducer = combineReducers({
  auth: authReducer,
  visitors: visitorsReducer,
  [api.reducerPath]: api.reducer,
});

export type RootState = ReturnType<typeof appReducer>;

/**
 * When a session ends, start from an empty state. This drops every cached API response,
 * so the next person to log in on this browser can never see the previous user's data.
 */
const rootReducer = (state: RootState | undefined, action: UnknownAction): RootState =>
  appReducer(sessionEnded.match(action) ? undefined : state, action);

export function createStore() {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
  });
}

export const store = createStore();

export type AppStore = ReturnType<typeof createStore>;
export type AppDispatch = AppStore['dispatch'];
