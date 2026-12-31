/** A document as `useDraft` keeps it (f-page-editor t-201). */

import type { DraftSource } from '@/components/app/admin/drafts/use-draft';
import {
  changedDocumentParts,
  tidyDocumentWords,
  type DocumentWords,
} from '@/lib/app/content/admin/document-draft';
import type { DocumentEditorView } from '@/lib/app/content/admin/document-editor';
import {
  documentDiscardEndpoint,
  documentDraftEndpoint,
  documentEndpoint,
  documentHistoryEndpoint,
  documentPublishEndpoint,
  documentRestoreEndpoint,
} from '@/lib/app/content/admin/documents-endpoint';
import { typedBlocks } from '@/lib/app/content/document-words';

export type DocumentDraftSource = DraftSource<DocumentWords, DocumentEditorView>;

export function documentDraftSource(id: string, name: string): DocumentDraftSource {
  return {
    name,
    answer: 'document',
    endpoints: {
      view: documentEndpoint(id),
      draft: documentDraftEndpoint(id),
      discard: (draft) => documentDiscardEndpoint(id, draft),
      publish: documentPublishEndpoint(id),
      history: documentHistoryEndpoint(id),
      restore: documentRestoreEndpoint(id),
    },
    onScreen: (kept) => ({ ...kept, blocks: typedBlocks(kept.blocks) }),
    isKept: (typed, view) =>
      changedDocumentParts(
        view.draft?.words ?? view.published,
        tidyDocumentWords(typed, { published: view.published, version: view.version })
      ).length === 0,
  };
}
