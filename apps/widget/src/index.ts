import { io } from 'socket.io-client';
import { INTERACTIVE_SELECTOR, describeClick } from './click.js';
import { IdleMonitor } from './idle.js';
import { buildHandshake, loadIdentity, type KeyValueStore } from './identity.js';
import { currentPath, watchNavigation } from './navigation.js';
import { Tracker, type AckLike } from './tracker.js';

const KEY_FORMAT = /^ef_[0-9a-f]{32}$/;
/** How long to wait for the server's answer before a send counts as failed and is retried. */
const ACK_TIMEOUT_MS = 5000;
/** Things a visitor does that mean "still here". Cheap to listen to: they only record a time. */
const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'scroll', 'touchstart', 'click'] as const;

/** Browsers can throw just for touching storage, so look it up defensively. */
function safeStorage(read: () => Storage): KeyValueStore | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

function boot(script: HTMLScriptElement | null): void {
  const publicKey = script?.dataset['key'];
  const api = script?.dataset['api']?.replace(/\/+$/, '');

  if (!publicKey || !KEY_FORMAT.test(publicKey) || !api) {
    console.warn('[EngageFlow] Not started: the script needs data-key and data-api.');
    return;
  }

  const identity = loadIdentity(
    { local: safeStorage(() => localStorage), session: safeStorage(() => sessionStorage) },
    () => crypto.randomUUID(),
  );

  const socket = io(`${api}/visitor`, {
    auth: buildHandshake({ publicKey, identity, referrer: document.referrer }),
  });
  // A tracker must never disturb the page it sits on, so problems stay quiet.
  socket.on('connect_error', () => undefined);

  const idle = new IdleMonitor({
    now: () => Date.now(),
    isHidden: () => document.visibilityState === 'hidden',
  });

  const tracker = new Tracker({
    send: async (message) =>
      (await socket.timeout(ACK_TIMEOUT_MS).emitWithAck('event', message)) as AckLike,
    reconnect: () => {
      socket.disconnect().connect();
    },
    close: () => {
      socket.disconnect();
    },
    newId: () => crypto.randomUUID(),
    now: () => new Date(),
    isIdle: () => idle.isIdle(),
  });

  // The tracker sends only while connected, and sends everything that waited when it reconnects.
  socket.on('connect', () => tracker.setConnected(true));
  socket.on('disconnect', () => tracker.setConnected(false));

  tracker.start(currentPath(location));
  watchNavigation(() => tracker.pageView(currentPath(location)));

  for (const name of ACTIVITY_EVENTS) {
    document.addEventListener(
      name,
      () => {
        idle.activity();
        tracker.onActivity();
      },
      { capture: true, passive: true },
    );
  }
  // Switching tabs changes idle immediately: tell the server now, not at the next heartbeat.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') idle.activity();
    tracker.heartbeat();
  });

  // `capture` sees the click even if the site's own code stops it from bubbling.
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const element = target?.closest(INTERACTIVE_SELECTOR);
      if (!element || element.closest('[data-ef-ignore]')) return;
      const described = describeClick(element);
      if (described) tracker.click(currentPath(location), described.tag, described.label);
    },
    true,
  );
}

// `currentScript` only exists while the script first runs, so read it right away.
boot(document.currentScript instanceof HTMLScriptElement ? document.currentScript : null);
