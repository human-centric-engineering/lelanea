/**
 * The words a page shows: what is published, or an admin's draft
 * (f-page-editor t-200).
 *
 * A web page is previewed at its own address with `?words=draft`, so the editor
 * shows the real page. **The flag does nothing for anyone who is not an
 * admin**: the session is checked here, on the server, before the draft is
 * read, and everyone else gets the published words, unmarked.
 *
 * A preview also marks its words, so the editor can find them in the page:
 * `data-page-field` on each paragraph of a field, and `data-page-borrowed` on a
 * part whose words are edited elsewhere. A visitor's page carries neither.
 */

import { getDraftWords } from '@/lib/app/content/admin/page-editor';
import { DRAFT_PREVIEW_PARAM, DRAFT_PREVIEW_VALUE } from '@/lib/app/content/admin/pages-endpoint';
import {
  paragraphsOf,
  type PageDefinition,
  type PageId,
  type PageWords,
} from '@/lib/app/content/page-definitions';
import { getPageWords, parsePageWords } from '@/lib/app/content/page-store';
import { typedWords } from '@/lib/app/content/page-words';
import { PLATFORM_ADMIN_ROLE } from '@/lib/auth/roles';
import { hasRole } from '@/lib/auth/utils';

type MarkAttributes = Record<`data-page-${string}`, string>;

export interface PageMarks {
  /** Spread on each element that holds a paragraph of this field. */
  field(key: string): MarkAttributes;
  /**
   * The paragraphs to draw for a `text` field. An empty one draws nothing for a
   * visitor, and one empty paragraph for the editor, which needs an element to
   * type in.
   */
  paragraphs(words: string): string[];
  /** Spread on a part whose words come from a content collection. */
  borrowed(collection: PageDefinition['borrows'][number]['collection']): MarkAttributes;
}

/** What a visitor's page carries: no marks. */
export const NO_MARKS: PageMarks = {
  field: () => ({}),
  paragraphs: paragraphsOf,
  borrowed: () => ({}),
};

const EDITOR_MARKS: PageMarks = {
  field: (key) => ({ 'data-page-field': key }),
  paragraphs: (words) => {
    const paragraphs = paragraphsOf(words);
    return paragraphs.length > 0 ? paragraphs : [''];
  },
  borrowed: (collection) => ({ 'data-page-borrowed': collection }),
};

export interface ShownWords<Id extends PageId> {
  words: PageWords<Id>;
  marks: PageMarks;
}

export type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** A page's draft, marked for the editor. The caller has checked for an admin. */
export async function draftWordsForEditor<Id extends PageId>(id: Id): Promise<ShownWords<Id>> {
  // Checked against the page's fields, so every one of its keys is there.
  const words = parsePageWords(id, typedWords(await getDraftWords(id))) as PageWords<Id>;
  return { words, marks: EDITOR_MARKS };
}

export async function getShownWords<Id extends PageId>(
  id: Id,
  searchParams?: PageSearchParams
): Promise<ShownWords<Id>> {
  const asked = (await searchParams)?.[DRAFT_PREVIEW_PARAM] === DRAFT_PREVIEW_VALUE;
  if (asked && (await hasRole(PLATFORM_ADMIN_ROLE))) return draftWordsForEditor(id);
  return { words: await getPageWords(id), marks: NO_MARKS };
}
