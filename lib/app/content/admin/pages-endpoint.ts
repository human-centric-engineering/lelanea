/**
 * Where the page editor lives (f-page-editor t-200): its admin pages, the API
 * behind them, and the flag that shows a draft on the real page. Client-safe.
 */

/** The list of pages, which the nav links to. */
export const PAGES_ADMIN_PAGE = '/admin/app/pages';

/** One page's editor. */
export function pageEditorPage(id: string): string {
  return `${PAGES_ADMIN_PAGE}/${encodeURIComponent(id)}`;
}

/** Every page and whether it has a draft. `GET`. */
export const PAGES_ENDPOINT = '/api/v1/admin/app/pages';

/** One page's published words and its draft. `GET`. */
export function pageEndpoint(id: string): string {
  return `${PAGES_ENDPOINT}/${encodeURIComponent(id)}`;
}

/** `PUT { words, draftVersion }` saves the draft, `DELETE ?draftVersion=N` discards it. */
export function pageDraftEndpoint(id: string): string {
  return `${pageEndpoint(id)}/draft`;
}

/** `POST { draftVersion, revisionRead, note? }` makes the draft what everyone sees. */
export function pagePublishEndpoint(id: string): string {
  return `${pageEndpoint(id)}/publish`;
}

/** Every published version, newest first. `GET`. */
export function pageHistoryEndpoint(id: string): string {
  return `${pageEndpoint(id)}/history`;
}

/** `POST { revision, draftVersion }` puts an old version's words into the draft. */
export function pageRestoreEndpoint(id: string): string {
  return `${pageEndpoint(id)}/restore`;
}

/** An email with its draft words, as HTML. `GET`. A web page is previewed at its own address. */
export function pagePreviewEndpoint(id: string): string {
  return `${pageEndpoint(id)}/preview`;
}

/**
 * The query that shows an admin a page's draft, with its editable words marked.
 * It does nothing for anyone else (`page-preview.ts`).
 */
export const DRAFT_PREVIEW_PARAM = 'words';
export const DRAFT_PREVIEW_VALUE = 'draft';
