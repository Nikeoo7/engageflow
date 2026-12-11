import { io } from 'socket.io-client';
import { INTERACTIVE_SELECTOR, describeClick } from './click.js';
import { buildHandshake, loadIdentity, type KeyValueStore } from './identity.js';
import { currentPath, watchNavigation } from './navigation.js';
import { Tracker } from './tracker.js';

const KEY_FORMAT = /^ef_[0-9a-f]{32}$/;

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

  const tracker = new Tracker({
    socket,
    newId: () => crypto.randomUUID(),
    now: () => new Date(),
  });

  tracker.start(currentPath(location));
  watchNavigation(() => tracker.pageView(currentPath(location)));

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
