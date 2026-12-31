'use client';

/** A page's words as `useDraft` keeps them, typed field by field (f-page-editor t-200). */

import { useCallback, useMemo } from 'react';

import {
  useDraft,
  type DraftSource,
  type DraftState,
} from '@/components/app/admin/drafts/use-draft';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import {
  pageDiscardEndpoint,
  pageDraftEndpoint,
  pageEndpoint,
  pageHistoryEndpoint,
  pagePublishEndpoint,
  pageRestoreEndpoint,
} from '@/lib/app/content/admin/pages-endpoint';
import type { PageDefinition } from '@/lib/app/content/page-definitions';
import { tidyPageWords, typedWords, type StoredWords } from '@/lib/app/content/page-words';

export type PageDraftSource = DraftSource<StoredWords, PageEditorView>;

export function pageDraftSource(page: PageDefinition): PageDraftSource {
  return {
    name: page.name,
    answer: 'page',
    endpoints: {
      view: pageEndpoint(page.id),
      draft: pageDraftEndpoint(page.id),
      discard: (draft) => pageDiscardEndpoint(page.id, draft),
      publish: pagePublishEndpoint(page.id),
      history: pageHistoryEndpoint(page.id),
      restore: pageRestoreEndpoint(page.id),
    },
    onScreen: typedWords,
    isKept: (typed, view) => {
      const kept = view.draft?.words ?? view.published;
      const tidied = tidyPageWords(page, typed);
      return page.fields.every((field) => tidied[field.key] === kept[field.key]);
    },
  };
}

export interface PageDraftState extends DraftState<StoredWords, PageEditorView> {
  source: PageDraftSource;
  type: (key: string, value: string) => void;
}

export function usePageDraft(page: PageDefinition, initial: PageEditorView): PageDraftState {
  const source = useMemo(() => pageDraftSource(page), [page]);
  const draft = useDraft(source, initial);
  const { change } = draft;
  const type = useCallback(
    (key: string, value: string) => change((words) => ({ ...words, [key]: value })),
    [change]
  );
  return { ...draft, source, type };
}
