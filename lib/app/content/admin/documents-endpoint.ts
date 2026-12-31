/**
 * Where the document editor lives (f-page-editor t-201): its admin page and the
 * API behind it, the same shape as a page's (`pages-endpoint.ts`). Client-safe.
 */

import { contentAdminPage } from '@/lib/app/content/admin/endpoint';

/** One document's editor. */
export function documentEditorPage(id: string): string {
  return `${contentAdminPage('documents')}/${encodeURIComponent(id)}`;
}

/** One document's published words and its draft. `GET`. */
export function documentEndpoint(id: string): string {
  return `/api/v1/admin/app/documents/${encodeURIComponent(id)}`;
}

/** `PUT { words, draft, revisionRead }` saves the draft; `DELETE` discards it (`documentDiscardEndpoint`). */
export function documentDraftEndpoint(id: string): string {
  return `${documentEndpoint(id)}/draft`;
}

/** `DELETE` throws away the one draft that was read. */
export function documentDiscardEndpoint(
  id: string,
  draft: { id: string; version: number }
): string {
  const read = new URLSearchParams({ draftId: draft.id, draftVersion: String(draft.version) });
  return `${documentDraftEndpoint(id)}?${read.toString()}`;
}

/** `POST { draft, revisionRead, askAgain }` makes the draft what everyone reads. */
export function documentPublishEndpoint(id: string): string {
  return `${documentEndpoint(id)}/publish`;
}

/** Every published version, newest first. `GET`. */
export function documentHistoryEndpoint(id: string): string {
  return `${documentEndpoint(id)}/history`;
}

/** `POST { revision, draft }` puts an old version's words into the draft. */
export function documentRestoreEndpoint(id: string): string {
  return `${documentEndpoint(id)}/restore`;
}
