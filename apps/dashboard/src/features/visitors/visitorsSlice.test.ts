import { describe, expect, it } from 'vitest';
import { createStore } from '../../app/store';
import { sessionEnded } from '../auth/authSlice';
import { makeVisitor } from '../../test/visitors';
import {
  cleared,
  connectionChanged,
  selectVisitors,
  snapshotReceived,
  visitorLeft,
  visitorUpdated,
} from './visitorsSlice';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

describe('visitorsSlice', () => {
  it('replaces everything when a snapshot arrives', () => {
    const store = createStore();
    store.dispatch(visitorUpdated(makeVisitor({ sessionId: A })));

    store.dispatch(snapshotReceived([makeVisitor({ sessionId: B })]));

    expect(selectVisitors(store.getState()).map((v) => v.sessionId)).toEqual([B]);
  });

  it('replaces the row of a visitor who is updated instead of adding another', () => {
    const store = createStore();
    store.dispatch(visitorUpdated(makeVisitor({ sessionId: A, currentPath: '/' })));

    store.dispatch(visitorUpdated(makeVisitor({ sessionId: A, currentPath: '/pricing' })));

    const visitors = selectVisitors(store.getState());
    expect(visitors).toHaveLength(1);
    expect(visitors[0]?.currentPath).toBe('/pricing');
  });

  it('removes a visitor who left, and ignores one it never saw', () => {
    const store = createStore();
    store.dispatch(visitorUpdated(makeVisitor({ sessionId: A })));

    store.dispatch(visitorLeft(B));
    expect(selectVisitors(store.getState())).toHaveLength(1);

    store.dispatch(visitorLeft(A));
    expect(selectVisitors(store.getState())).toHaveLength(0);
  });

  it('lists the newest arrival first', () => {
    const store = createStore();
    store.dispatch(
      snapshotReceived([
        makeVisitor({ sessionId: A, startedAt: '2026-12-12T09:00:00.000Z' }),
        makeVisitor({ sessionId: B, startedAt: '2026-12-12T09:30:00.000Z' }),
      ]),
    );

    expect(selectVisitors(store.getState()).map((v) => v.sessionId)).toEqual([B, A]);
  });

  it('starts empty again when cleared or when the session ends', () => {
    const store = createStore();
    store.dispatch(visitorUpdated(makeVisitor({ sessionId: A })));
    store.dispatch(connectionChanged('live'));

    store.dispatch(cleared());
    expect(store.getState().visitors).toEqual({ connection: 'connecting', bySessionId: {} });

    store.dispatch(visitorUpdated(makeVisitor({ sessionId: A })));
    store.dispatch(sessionEnded());
    expect(selectVisitors(store.getState())).toHaveLength(0);
  });
});
