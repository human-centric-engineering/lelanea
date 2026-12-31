'use client';

/**
 * What the buttons above an editor do to its draft (f-page-editor t-200,
 * t-201): save what is typed and open a dialog, throw the draft away, or take
 * the latest words. Shared, so a page and a document behave the same.
 */

import { useCallback, useRef, useState, type RefObject } from 'react';

import { send } from '@/components/app/admin/content/client';
import type { DraftSource, DraftState, DraftView } from '@/components/app/admin/drafts/use-draft';
import type { SaveFailure } from '@/lib/errors/save-error';
import { useSaveFailure } from '@/lib/hooks/use-save-failure';

export type DraftDialog = 'review' | 'versions' | 'discard';

export interface DraftActions<V> {
  /** Why the last button did not work. */
  failure: SaveFailure | null;
  dialog: DraftDialog | null;
  /** What the last button did, until something is typed. */
  said: string;
  busy: boolean;
  hasDraft: boolean;
  /** For the Versions button, where the keyboard goes when its own button has gone. */
  versionsRef: RefObject<HTMLButtonElement | null>;
  typing: () => void;
  open: (next: DraftDialog, button: HTMLButtonElement) => Promise<void>;
  close: () => void;
  returnFocus: (event: Event) => void;
  /** Show the view an answer brought, and say what happened. */
  take: (next: V, message: string) => void;
  discard: () => Promise<void>;
  reload: () => Promise<void>;
}

export function useDraftActions<W, V extends DraftView<W>>(
  source: DraftSource<W, V>,
  draft: DraftState<W, V>
): DraftActions<V> {
  const save = useSaveFailure({ fallback: 'That did not work. Try again.' });
  const { clear: clearFailure } = save;
  const { view, status } = draft;
  const [dialog, setDialog] = useState<DraftDialog | null>(null);
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const versionsRef = useRef<HTMLButtonElement>(null);

  /** Something is being typed: what was said about the last button no longer holds. */
  const typing = useCallback(() => {
    setSaid('');
    clearFailure();
  }, [clearFailure]);

  async function open(next: DraftDialog, button: HTMLButtonElement) {
    opener.current = button;
    clearFailure();
    // Looking at the versions is no reason to start a draft nobody typed.
    if (next === 'versions' && draft.correctable) return setDialog(next);
    const kept = await draft.flush();
    // Typed back to what is published, there is no draft left to review or
    // discard. Asking for the dialog anyway would open it at the next save.
    if (kept && (next === 'versions' || kept.draft)) setDialog(next);
  }

  /**
   * Back to the button that opened the dialog. Publishing and discarding take
   * that button away, and then Versions, which is always there, is next to it.
   */
  function returnFocus(event: Event) {
    event.preventDefault();
    const button = opener.current;
    (button?.isConnected && !button.disabled ? button : versionsRef.current)?.focus();
  }

  function take(next: V, message: string) {
    clearFailure();
    draft.accept(next);
    setDialog(null);
    setSaid(message);
  }

  async function discard() {
    if (!view.draft) return;
    setBusy(true);
    const result = await send<Record<string, V>>('DELETE', source.endpoints.discard(view.draft));
    setBusy(false);
    setDialog(null);
    if (result.ok) take(result.data[source.answer], 'Draft discarded. This is what is published.');
    else save.show(result.message);
  }

  async function reload() {
    clearFailure();
    // A save answered after this read would put the old words back.
    await draft.stop();
    const result = await send<Record<string, V>>('GET', source.endpoints.view);
    if (result.ok) take(result.data[source.answer], 'These are the latest words.');
    else {
      save.show(result.message);
      void draft.flush();
    }
  }

  return {
    failure: save.failure,
    dialog,
    said,
    busy,
    hasDraft: view.draft !== null || status !== 'saved',
    versionsRef,
    typing,
    open,
    close: () => setDialog(null),
    returnFocus,
    take,
    discard,
    reload,
  };
}
