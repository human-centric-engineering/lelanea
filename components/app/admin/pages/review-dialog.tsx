'use client';

/** Every change, word by word, before it goes live (f-page-editor t-200). */

import { useState } from 'react';

import { Changes } from '@/components/app/admin/pages/changes';
import { send } from '@/components/app/admin/content/client';
import { FieldRow } from '@/components/app/admin/content/parts';
import { SaveError } from '@/components/forms/form-error';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { PageDraft, PageEditorView } from '@/lib/app/content/admin/page-editor';
import { pagePublishEndpoint } from '@/lib/app/content/admin/pages-endpoint';
import { MAX_NOTE_LENGTH } from '@/lib/app/content/admin/pages-validation';
import type { PageDefinition } from '@/lib/app/content/page-definitions';
import { wordProblems } from '@/lib/app/content/page-words';
import { useSaveFailure } from '@/lib/hooks/use-save-failure';

export function ReviewDialog({
  page,
  view,
  draft,
  onClose,
  onPublished,
  onCloseAutoFocus,
}: {
  page: PageDefinition;
  view: PageEditorView;
  draft: PageDraft;
  onClose: () => void;
  /** Where the keyboard goes back to. */
  onCloseAutoFocus: (event: Event) => void;
  onPublished: (view: PageEditorView) => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const save = useSaveFailure({ fallback: 'The page was not published. Try again.' });
  const problems = wordProblems(page, draft.words);

  async function publish() {
    setBusy(true);
    save.clear();
    const result = await send<{ page: PageEditorView }>('POST', pagePublishEndpoint(page.id), {
      draft: { id: draft.id, version: draft.version },
      revisionRead: view.revision,
      note,
    });
    setBusy(false);
    if (result.ok) onPublished(result.data.page);
    else save.show(result.message);
  }

  return (
    // Not closed while publishing: words typed meanwhile would be replaced by the answer.
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        className="flex max-h-[90vh] max-w-3xl flex-col"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Review your changes to {page.name}</DialogTitle>
          <DialogDescription>
            {page.surface === 'email'
              ? 'Once published, the next email sent uses these words.'
              : 'Once published, the next visitor sees these words.'}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {draft.behind && (
            <p className="rounded-md border border-amber-500 p-3 text-sm" role="status">
              The published words changed after this draft was started. Publishing makes the page
              say exactly what is shown here, so check that nothing newer is being undone.
            </p>
          )}
          <Changes page={page} before={view.published} after={draft.words} />
        </div>
        {problems.length > 0 ? (
          <div role="status" className="rounded-md border border-amber-500 p-3 text-sm">
            <p className="font-medium">Before you can publish:</p>
            <ul className="mt-1 list-disc pl-5">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </div>
        ) : (
          <FieldRow
            id="publish-note"
            label="Note (optional)"
            help="A few words on why this changed. It is kept with this version, so you can find it again under Versions. Only admins see it."
          >
            <Input
              id="publish-note"
              value={note}
              maxLength={MAX_NOTE_LENGTH}
              onChange={(event) => setNote(event.target.value)}
            />
          </FieldRow>
        )}
        <SaveError failure={save.failure} />
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Keep editing
          </Button>
          <Button
            type="button"
            disabled={busy || problems.length > 0}
            onClick={() => void publish()}
          >
            {busy ? 'Publishing…' : 'Publish'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
