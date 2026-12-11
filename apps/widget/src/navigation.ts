/** The current page as the server wants it: the path only. Query and hash can hold secrets. */
export function currentPath(location: Pick<Location, 'pathname'>): string {
  return location.pathname.slice(0, 2048) || '/';
}

/**
 * Calls `onChange` whenever the page changes without a reload: the back/forward buttons and
 * single-page apps, which change the address with history.pushState or replaceState.
 * The browser sends no event for those two, so the widget wraps them (and calls the original).
 */
export function watchNavigation(onChange: () => void): void {
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method];
    history[method] = function (this: History, ...args: Parameters<History[typeof method]>) {
      const result = original.apply(this, args);
      onChange();
      return result;
    };
  }
  window.addEventListener('popstate', onChange);
}
