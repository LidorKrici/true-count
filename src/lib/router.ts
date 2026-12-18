import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { reducedMotion } from './motion';

/** Hash routing: works from any static host and inside an installed PWA. */
function read(): string {
  const hash = window.location.hash.replace(/^#/, '');
  return hash.startsWith('/') ? hash : '/learn';
}

/** Route changes cross-fade through the View Transitions API where it exists. */
function subscribe(cb: () => void): () => void {
  const handler = () => {
    const doc = document as Document & { startViewTransition?: (fn: () => void) => { ready: Promise<void>; finished: Promise<void> } };
    if (!doc.startViewTransition || reducedMotion()) return cb();
    const vt = doc.startViewTransition(() => flushSync(cb));
    // A resize or a fast second navigation aborts the transition; the route still changes.
    vt.ready.catch(() => {});
    vt.finished.catch(() => {});
  };
  window.addEventListener('hashchange', handler);
  return () => window.removeEventListener('hashchange', handler);
}

export interface Route {
  path: string;
  parts: string[];
}

/** Call once, at the top of the app: each caller would start its own transition. */
export function useRoute(): Route {
  const path = useSyncExternalStore(subscribe, read);
  return { path, parts: path.split('/').filter(Boolean) };
}

export function go(path: string, replace = false): void {
  if (replace) {
    const url = new URL(window.location.href);
    url.hash = path;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = path;
  }
  window.scrollTo(0, 0);
}

export function href(path: string): string {
  return `#${path}`;
}
