'use client';

/**
 * A page's words while they are being typed, and keeping them as a draft
 * (f-page-editor t-200).
 *
 * Saved after a pause in typing, one request at a time: each save names the
 * draft the last one returned, so two at once would refuse each other. A
 * refused save stops the saving until the latest words are taken, because every
 * later one would be refused too, and what was typed stays on screen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { send } from '@/components/app/admin/content/client';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import { pageDraftEndpoint, pageEndpoint } from '@/lib/app/content/admin/pages-endpoint';
import type { PageDefinition } from '@/lib/app/content/page-definitions';
import { tidyPageWords, typedWords, type StoredWords } from '@/lib/app/content/page-words';

export const SAVE_AFTER_MS = 900;
/**
 * The least time between two saves made while typing. An admin may make 30
 * requests a minute in all, and someone typing in short bursts would reach that
 * on saves alone. Leaving, and every button, saves at once.
 */
export const SAVE_GAP_MS = 4000;

export type DraftStatus = 'saved' | 'saving' | 'waiting' | 'failed';

export interface PageDraftState {
  /** The page as last kept or read from the server. */
  view: PageEditorView;
  /** The words on screen, as typed. */
  words: StoredWords;
  status: DraftStatus;
  /** Why the last save did not happen. Gone once one does. */
  problem: string | null;
  /** The problem is that someone else's words are newer: saving again cannot help. */
  refused: boolean;
  /** Goes up each time `accept` replaces the words on screen. */
  accepted: number;
  type: (key: string, value: string) => void;
  /** Keep everything typed so far. Resolves to the page as kept, or null if it was not. */
  flush: () => Promise<PageEditorView | null>;
  /** Save nothing more, and wait for a save already sent. `flush` or `accept` starts again. */
  stop: () => Promise<void>;
  /** Take the page as the server now has it, in place of what is on screen. */
  accept: (next: PageEditorView) => void;
}

const UNSAVED = 'Your last changes are not saved, and leaving may lose them. Leave anyway?';

/** Saves still being sent for an editor that has been left. */
const leaving = new Set<Promise<unknown>>();

/** Resolves once they have been answered, so what is read next includes them. */
export async function draftsKept(): Promise<void> {
  await Promise.allSettled(leaving);
}

function wordsOf(view: PageEditorView): StoredWords {
  return typedWords(view.draft?.words ?? view.published);
}

/** Someone else saved or published since these words were read. */
function isRefusal(details: unknown): boolean {
  return (
    typeof details === 'object' &&
    details !== null &&
    'reason' in details &&
    (details.reason === 'draft_moved' || details.reason === 'revision_moved')
  );
}

export function usePageDraft(page: PageDefinition, initial: PageEditorView): PageDraftState {
  const [view, setView] = useState(initial);
  const [words, setWords] = useState(() => wordsOf(initial));
  const [status, setStatus] = useState<DraftStatus>('saved');
  const [problem, setProblem] = useState<{ message: string; refused: boolean } | null>(null);

  const [accepted, setAccepted] = useState(0);

  // What the save loop reads, kept outside render so it is never a stale copy.
  const now = useRef({
    view: initial,
    words: wordsOf(initial),
    problem: null as { refused: boolean } | null,
    stopped: false,
    /** Whether this editor has been used, so a late read must not replace its words. */
    used: false,
    /** Bumped by `accept`: an answer to an earlier save is about other words. */
    generation: 0,
    /** When the last save was sent. */
    sentAt: -Infinity,
  });
  const saving = useRef<Promise<PageEditorView | null> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const isDirty = useCallback(() => {
    const kept = now.current.view.draft?.words ?? now.current.view.published;
    const typed = tidyPageWords(page, now.current.words);
    return page.fields.some((field) => typed[field.key] !== kept[field.key]);
  }, [page]);

  const flush = useCallback((): Promise<PageEditorView | null> => {
    clearTimer();
    now.current.used = true;
    now.current.stopped = false;
    if (saving.current) return saving.current;

    const { generation } = now.current;
    const run = async (): Promise<PageEditorView | null> => {
      if (now.current.problem?.refused) return null;
      while (isDirty()) {
        if (now.current.stopped) return null;
        setStatus('saving');
        now.current.sentAt = Date.now();
        const read = now.current.view.draft;
        const result = await send<{ page: PageEditorView }>('PUT', pageDraftEndpoint(page.id), {
          words: now.current.words,
          draft: read && { id: read.id, version: read.version },
          revisionRead: now.current.view.revision,
        });
        if (now.current.generation !== generation) return null;
        if (!result.ok) {
          const refused = isRefusal(result.details);
          now.current.problem = { refused };
          setProblem({ message: result.message, refused });
          setStatus('failed');
          return null;
        }
        now.current.view = result.data.page;
        setView(result.data.page);
      }
      // Everything typed is kept, or was typed back to what is.
      now.current.problem = null;
      setProblem(null);
      setStatus('saved');
      return now.current.view;
    };
    const mine = run().finally(() => {
      if (saving.current === mine) saving.current = null;
    });
    saving.current = mine;
    return mine;
  }, [clearTimer, isDirty, page.id]);

  const type = useCallback(
    (key: string, value: string) => {
      now.current.used = true;
      now.current.words = { ...now.current.words, [key]: value };
      setWords(now.current.words);
      if (now.current.problem?.refused || now.current.stopped) return;
      setStatus('waiting');
      clearTimer();
      const gapLeft = now.current.sentAt + SAVE_GAP_MS - Date.now();
      timer.current = setTimeout(() => void flush(), Math.max(SAVE_AFTER_MS, gapLeft));
    },
    [clearTimer, flush]
  );

  const stop = useCallback(async () => {
    clearTimer();
    now.current.used = true;
    now.current.stopped = true;
    await saving.current;
  }, [clearTimer]);

  const accept = useCallback(
    (next: PageEditorView) => {
      clearTimer();
      saving.current = null;
      now.current = {
        ...now.current,
        view: next,
        words: wordsOf(next),
        problem: null,
        stopped: false,
        generation: now.current.generation + 1,
      };
      setView(next);
      setWords(now.current.words);
      setAccepted(now.current.generation);
      setProblem(null);
      setStatus('saved');
    },
    [clearTimer]
  );

  // Back shows this page as the browser first had it, not as it is. Read it
  // once more, and take it if it has moved on and nobody has begun. A failed
  // read changes nothing: a save from old words is refused anyway.
  useEffect(() => {
    let gone = false;
    void draftsKept()
      .then(() => send<{ page: PageEditorView }>('GET', pageEndpoint(page.id)))
      .then((result) => {
        if (gone || !result.ok || now.current.used || now.current.generation > 0) return;
        const had = now.current.view;
        const next = result.data.page;
        if (
          next.revision !== had.revision ||
          next.draft?.id !== had.draft?.id ||
          next.draft?.version !== had.draft?.version
        ) {
          accept(next);
        }
      });
    return () => {
      gone = true;
    };
  }, [accept, page.id]);

  // Leaving with words not yet kept: the browser asks first.
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => {
      if (isDirty()) event.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [isDirty]);

  // A link inside the admin does not unload the page. Words still to be saved
  // are saved on the way out (below), so this asks only when saving has failed.
  // Capture, so it is asked before the link acts.
  useEffect(() => {
    const ask = (event: MouseEvent) => {
      if (now.current.problem === null || !isDirty()) return;
      // Another tab or window: this page stays where it is.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link || link.getAttribute('target') === '_blank') return;
      if (window.confirm(UNSAVED)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('click', ask, true);
    return () => document.removeEventListener('click', ask, true);
  }, [isDirty]);

  useEffect(
    () => () => {
      const { problem: last, stopped } = now.current;
      if (last?.refused || stopped || !isDirty()) return;
      const kept = flush();
      leaving.add(kept);
      void kept.finally(() => leaving.delete(kept));
    },
    [flush, isDirty]
  );

  return {
    view,
    words,
    status,
    problem: problem?.message ?? null,
    refused: problem?.refused ?? false,
    accepted,
    type,
    flush,
    stop,
    accept,
  };
}
