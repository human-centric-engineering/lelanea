import * as React from 'react';

import { isHeartPiece, type HeartPiece } from '@/lib/app/onboarding/heart';

/**
 * Which piece the Heart page has open, held in the address: `/app#the_mission`
 * (f-introduction t-206).
 *
 * Opening one adds an entry to the browser's history, so Back closes it rather
 * than leaving the app, Forward opens it again, and a reload finds it open. The
 * part after `#` rather than a query: the router takes a query as a different
 * page, and would throw this one away and its place with it.
 *
 * Next's router works with `pushState` and `replaceState` called directly, and
 * keeps its own state beside ours in the entry.
 */

/** On an entry this page added, so closing knows that going back stays here. */
const ADDED = 'heartPiece';
/** `pushState` and `replaceState` tell nobody, so this does. */
const CHANGED = 'heart-piece-changed';
const EVENTS = ['popstate', 'hashchange', CHANGED] as const;

function subscribe(onChange: () => void): () => void {
  EVENTS.forEach((name) => window.addEventListener(name, onChange));
  return () => EVENTS.forEach((name) => window.removeEventListener(name, onChange));
}

function pieceInAddress(): HeartPiece | null {
  const id = window.location.hash.slice(1);
  return isHeartPiece(id) ? id : null;
}

function addedHere(): boolean {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && ADDED in state;
}

export function useOpenPiece(): {
  piece: HeartPiece | null;
  open: (piece: HeartPiece) => void;
  close: () => void;
} {
  const piece = React.useSyncExternalStore(subscribe, pieceInAddress, () => null);

  // Going back takes a moment. A second Escape in that moment must not go back
  // twice, which would leave the page.
  const closing = React.useRef(false);
  React.useEffect(() => {
    closing.current = false;
  }, [piece]);

  const open = React.useCallback((next: HeartPiece) => {
    window.history.pushState({ [ADDED]: true }, '', `#${next}`);
    window.dispatchEvent(new Event(CHANGED));
  }, []);

  const close = React.useCallback(() => {
    if (closing.current) return;
    if (addedHere()) {
      closing.current = true;
      window.history.back();
      return;
    }
    // The address was opened with a piece in it, so what is behind is elsewhere.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    window.dispatchEvent(new Event(CHANGED));
  }, []);

  return { piece, open, close };
}
