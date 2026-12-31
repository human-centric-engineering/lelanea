'use client';

/**
 * Words while they are being typed, and keeping them as a draft: a page's
 * (f-page-editor t-200) or a document's (t-201).
 *
 * Saved after a pause in typing, one request at a time: each save names the
 * draft the last one returned, so two at once would refuse each other. A
 * refused save stops the saving until the latest words are taken, because every
 * later one would be refused too, and what was typed stays on screen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { send } from '@/components/app/admin/content/client';
import type { Draft } from '@/lib/app/content/admin/drafts';

export const SAVE_AFTER_MS = 900;
/**
 * The least time between two saves made while typing. An admin may make 30
 * requests a minute in all, and someone typing in short bursts would reach that
 * on saves alone. Leaving, and every button, saves at once.
 */
export const SAVE_GAP_MS = 4000;

export type DraftStatus = 'saved' | 'saving' | 'waiting' | 'failed';

/** What an editor's routes answer about the thing it edits. */
export interface DraftView<W> {
  /** The published revision. */
  revision: number;
  published: W;
  draft: Draft<W> | null;
}

/** What is being edited, and how. Must be the same object from render to render. */
export interface DraftSource<W, V extends DraftView<W>> {
  /** What it is called, in a dialog's title. */
  name: string;
  /** What its routes call a view in their answers. */
  answer: 'page' | 'document';
  endpoints: {
    view: string;
    draft: string;
    discard: (draft: { id: string; version: number }) => string;
    publish: string;
    history: string;
    restore: string;
  };
  /** Kept words as an admin reads and types them. */
  onScreen: (kept: W) => W;
  /** Whether saving these would change nothing: they tidy to what is kept. */
  isKept: (typed: W, view: V) => boolean;
}

export interface DraftState<W, V extends DraftView<W>> {
  /** The thing as last kept or read from the server. */
  view: V;
  /** The words on screen, as typed. */
  words: W;
  status: DraftStatus;
  /** Why the last save did not happen. Gone once one does. */
  problem: string | null;
  /** The problem is that someone else's words are newer: saving again cannot help. */
  refused: boolean;
  /**
   * Nothing has been typed, yet what is stored would be put right by being
   * published: `[first name]` as text, say, which nothing fills in.
   */
  correctable: boolean;
  /** Goes up each time `accept` replaces the words on screen. */
  accepted: number;
  change: (update: (words: W) => W) => void;
  /** Keep everything typed so far. Resolves to the view as kept, or null if it was not. */
  flush: () => Promise<V | null>;
  /** Save nothing more, and wait for a save already sent. `flush` or `accept` starts again. */
  stop: () => Promise<void>;
  /** Take the view as the server now has it, in place of what is on screen. */
  accept: (next: V) => void;
}

const UNSAVED = 'Your last changes are not saved, and leaving may lose them. Leave anyway?';

/** Saves still being sent for an editor that has been left. */
const leaving = new Set<Promise<unknown>>();

/** Whether an editor has changed anything since the admin was loaded. */
let changedHere = false;

/**
 * Resolves once they have been answered, so what is read next includes them.
 * True when a list loaded earlier may no longer say what is there.
 */
export async function draftsKept(): Promise<boolean> {
  await Promise.allSettled(leaving);
  return changedHere;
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

export function useDraft<W, V extends DraftView<W>>(
  source: DraftSource<W, V>,
  initial: V
): DraftState<W, V> {
  const { endpoints, answer, onScreen, isKept } = source;
  const wordsOf = useCallback(
    (view: V) => onScreen(view.draft?.words ?? view.published),
    [onScreen]
  );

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
  const saving = useRef<Promise<V | null> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const isDirty = useCallback(() => !isKept(now.current.words, now.current.view), [isKept]);

  const flush = useCallback((): Promise<V | null> => {
    clearTimer();
    now.current.used = true;
    now.current.stopped = false;
    if (saving.current) return saving.current;

    const { generation } = now.current;
    const run = async (): Promise<V | null> => {
      if (now.current.problem?.refused) return null;
      while (isDirty()) {
        if (now.current.stopped) return null;
        setStatus('saving');
        now.current.sentAt = Date.now();
        const read = now.current.view.draft;
        const sent = now.current.words;
        const result = await send<Record<string, V>>('PUT', endpoints.draft, {
          words: sent,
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
        changedHere = true;
        now.current.view = result.data[answer];
        setView(now.current.view);
        // Kept as the server tidies them. Were that ever not how this screen
        // does, sending the same words again would never end.
        if (now.current.words === sent) break;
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
  }, [clearTimer, endpoints, isDirty, answer]);

  const change = useCallback(
    (update: (words: W) => W) => {
      now.current.used = true;
      now.current.words = update(now.current.words);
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
    (next: V) => {
      clearTimer();
      changedHere = true;
      saving.current = null;
      now.current = {
        ...now.current,
        view: next,
        words: wordsOf(next),
        problem: null,
        stopped: false,
        used: false,
        generation: now.current.generation + 1,
      };
      setView(next);
      setWords(now.current.words);
      setAccepted(now.current.generation);
      setProblem(null);
      setStatus('saved');
    },
    [clearTimer, wordsOf]
  );

  // Back shows this screen as the browser first had it, not as it is. Read it
  // once more, and take it if it has moved on and nobody has begun. A failed
  // read changes nothing: a save from old words is refused anyway.
  useEffect(() => {
    let gone = false;
    void draftsKept()
      .then(() => send<Record<string, V>>('GET', endpoints.view))
      .then((result) => {
        if (gone || !result.ok || now.current.used || now.current.generation > 0) return;
        const had = now.current.view;
        const next = result.data[answer];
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
  }, [accept, endpoints, answer]);

  // Leaving with words not yet kept: the browser asks first.
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => {
      if (now.current.used && isDirty()) event.preventDefault();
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
      const { problem: last, stopped, used } = now.current;
      // Looking at words that could be corrected is not changing them.
      if (!used || last?.refused || stopped || !isDirty()) return;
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
    correctable: status === 'saved' && view.draft === null && !isKept(words, view),
    accepted,
    change,
    flush,
    stop,
    accept,
  };
}
