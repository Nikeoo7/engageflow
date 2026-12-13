import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { visitorLeftEventSchema, visitorUpdatedEventSchema } from '@engageflow/contracts';
import { api } from '../api/api';
import { refreshSession } from '../api/session';
import { useAppDispatch, useAppStore } from '../app/hooks';
import { API_URL } from '../config';
import {
  cleared,
  connectionChanged,
  snapshotReceived,
  visitorLeft,
  visitorUpdated,
} from '../features/visitors/visitorsSlice';
import { isTokenExpired } from '../lib/token';
import { LiveFeed } from './liveFeed';

/**
 * Keeps the visitors in Redux up to date for one workspace:
 * 1. open the /agent socket (the server checks the access token and membership),
 * 2. once connected, load the current list over REST,
 * 3. apply the live changes that arrive (see LiveFeed for why the order matters).
 * Socket.IO reconnects by itself after a network drop; each reconnect loads the list again.
 */
export function useLiveVisitors(workspaceId: string): void {
  const dispatch = useAppDispatch();
  const store = useAppStore();

  useEffect(() => {
    const feed = new LiveFeed({
      snapshot: (visitors) => dispatch(snapshotReceived(visitors)),
      updated: (visitor) => dispatch(visitorUpdated(visitor)),
      left: (sessionId) => dispatch(visitorLeft(sessionId)),
    });
    // Each connect starts a new load. A slow load from an earlier connect must not win.
    let generation = 0;

    dispatch(connectionChanged('connecting'));

    const socket = io(`${API_URL}/agent`, {
      // Runs on every (re)connection attempt, so a reconnect always sends a fresh token.
      auth: (send) => {
        void (async () => {
          let token = store.getState().auth.accessToken;
          if (!token || isTokenExpired(token)) {
            await refreshSession(dispatch);
            token = store.getState().auth.accessToken;
          }
          send({ accessToken: token ?? '', workspaceId });
        })();
      },
    });

    socket.on('connect', () => {
      feed.reset();
      const mine = ++generation;
      const request = dispatch(
        api.endpoints.getLiveVisitors.initiate(workspaceId, { forceRefetch: true }),
      );
      request
        .unwrap()
        .then(({ visitors }) => {
          if (mine !== generation) return;
          feed.applySnapshot(visitors);
          dispatch(connectionChanged('live'));
        })
        .catch(() => {
          if (mine === generation) dispatch(connectionChanged('error'));
        })
        .finally(() => request.unsubscribe());
    });

    socket.on('visitor.updated', (message: unknown) => {
      const parsed = visitorUpdatedEventSchema.safeParse(message);
      if (parsed.success) feed.onUpdated(parsed.data.payload);
    });

    socket.on('visitor.left', (message: unknown) => {
      const parsed = visitorLeftEventSchema.safeParse(message);
      if (parsed.success) feed.onLeft(parsed.data.payload.sessionId);
    });

    socket.on('disconnect', () => {
      generation++;
      feed.reset();
      dispatch(connectionChanged('offline'));
    });

    // A refusal that carries a code (not a member, bad token) will not fix itself by retrying.
    // Plain network failures have no code: Socket.IO keeps retrying and we show "offline".
    socket.on('connect_error', (err: Error & { data?: { code?: string } }) => {
      dispatch(connectionChanged(err.data?.code ? 'error' : 'offline'));
    });

    return () => {
      generation++;
      socket.close();
      dispatch(cleared());
    };
  }, [dispatch, store, workspaceId]);
}
