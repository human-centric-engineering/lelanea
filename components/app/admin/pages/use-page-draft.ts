'use client';

/**
 * A page's words while they are being typed, and keeping them as a draft
 * (f-page-editor t-200).
 *
 * Saved after a pause in typing, one request at a time: each save names the
 * draft version the last one returned, so two at once would refuse each other.
 * A refused save stops the saving until the page is reloaded, because every
 * later one would be refused too, and what was typed stays on screen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { send } from '@/components/app/admin/content/client';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import { pageDraftEndpoint } from '@/lib/app/content/admin/pages-endpoint';
import type { PageDefinition } from '@/lib/app/content/page-definitions';
import { tidyPageWords, typedWords, type StoredWords } from '@/lib/app/content/page-words';

export const SAVE_AFTER_MS = 900;

export type DraftStatus = 'saved' | 'saving' | 'waiting' | 'failed';

export interface PageDraftState {
  /** The page as last kept or read from the server. */
  view: PageEditorView;
  /** The words on screen, as typed. */
  words: StoredWords;
  status: DraftStatus;
  type: (key: string, value: string) => void;
  flush: () => Promise<PageEditorView | null>;
  accept: (next: PageEditorView) => void;
}

function wordsOf(view: PageEditorView): StoredWords {
  return typedWords(view.draft?.words ?? view.published);
}

export function usePageDraft(
  page: PageDefinition,
  initial: PageEditorView,
  onFailure: (message: string) => void
): PageDraftState {
  const [view, setView] = useState(initial);
  const [words, setWords] = useState(() => wordsOf(initial));
  const [status, setStatus] = useState<DraftStatus>('saved');

  // What the save loop reads, kept outside render so it is never a stale copy.
  const now = useRef({ view: initial, words: wordsOf(initial), refused: false });
  const saving = useRef<Promise<PageEditorView | null> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDirty = useCallback(() => {
    const kept = now.current.view.draft?.words ?? now.current.view.published;
    const typed = tidyPageWords(page, now.current.words);
    return page.fields.some((field) => typed[field.key] !== kept[field.key]);
  }, [page]);

  /** Keep everything typed so far. Resolves to the page as kept, or null if it was refused. */
  const flush = useCallback((): Promise<PageEditorView | null> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (saving.current) return saving.current;

    const run = async (): Promise<PageEditorView | null> => {
      while (isDirty()) {
        if (now.current.refused) return null;
        setStatus('saving');
        const result = await send<{ page: PageEditorView }>('PUT', pageDraftEndpoint(page.id), {
          words: now.current.words,
          draftVersion: now.current.view.draft?.version ?? null,
        });
        if (!result.ok) {
          const details = result.details;
          now.current.refused =
            typeof details === 'object' &&
            details !== null &&
            'reason' in details &&
            details.reason === 'draft_moved';
          setStatus('failed');
          onFailure(result.message);
          return null;
        }
        now.current.view = result.data.page;
        setView(result.data.page);
      }
      setStatus('saved');
      return now.current.view;
    };
    saving.current = run().finally(() => {
      saving.current = null;
    });
    return saving.current;
  }, [isDirty, onFailure, page.id]);

  const type = useCallback(
    (key: string, value: string) => {
      now.current.words = { ...now.current.words, [key]: value };
      setWords(now.current.words);
      if (now.current.refused) return;
      setStatus('waiting');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [flush]
  );

  /** Take the page as the server now has it: after a publish, discard, restore or reload. */
  const accept = useCallback((next: PageEditorView) => {
    if (timer.current) clearTimeout(timer.current);
    now.current = { view: next, words: wordsOf(next), refused: false };
    setView(next);
    setWords(now.current.words);
    setStatus('saved');
  }, []);

  // Leaving with words not yet kept: the browser asks first.
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => {
      if (isDirty()) event.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [isDirty]);

  // Leaving by a link inside the admin does not unload the page: keep them.
  useEffect(
    () => () => {
      if (timer.current) void flush();
    },
    [flush]
  );

  return { view, words, status, type, flush, accept };
}
