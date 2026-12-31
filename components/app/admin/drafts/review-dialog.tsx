'use client';

/** Every change, word by word, before it goes live (f-page-editor t-200, t-201). */

import { useState, type ReactNode } from 'react';

import { send } from '@/components/app/admin/content/client';
import { FieldRow } from '@/components/app/admin/content/parts';
import type { DraftSource, DraftView } from '@/components/app/admin/drafts/use-draft';
import { SaveError } from '@/components/forms/form-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Draft } from '@/lib/app/content/admin/drafts';
import { MAX_NOTE_LENGTH } from '@/lib/app/content/admin/pages-validation';
import { useSaveFailure } from '@/lib/hooks/use-save-failure';

export function ReviewDialog<W, V extends DraftView<W>>({
  source,
  view,
  draft,
  description,
  problems,
  note: withNote = false,
  confirm,
  children,
  onClose,
  onPublished,
  onCloseAutoFocus,
}: {
  source: DraftSource<W, V>;
  view: V;
  draft: Draft<W>;
  /** What publishing does. */
  description: string;
  /** Why it cannot be published yet, one sentence each. */
  problems: readonly string[];
  /** A note is kept with a version of this. */
  note?: boolean;
  /** What publishing does to people that must be ticked first. Sent as `askAgain`. */
  confirm?: { what: ReactNode; label: string };
  /** The changes. */
  children: ReactNode;
  onClose: () => void;
  onPublished: (view: V) => void;
  /** Where the keyboard goes back to. */
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [note, setNote] = useState('');
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = useSaveFailure({ fallback: `${source.name} was not published. Try again.` });
  const waiting = confirm !== undefined && !ticked;

  async function publish() {
    setBusy(true);
    save.clear();
    const result = await send<Record<string, V>>('POST', source.endpoints.publish, {
      draft: { id: draft.id, version: draft.version },
      revisionRead: view.revision,
      ...(withNote && { note }),
      ...(confirm && { askAgain: ticked }),
    });
    setBusy(false);
    if (result.ok) onPublished(result.data[source.answer]);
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
          <DialogTitle>Review your changes to {source.name}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {draft.behind && (
            <p className="rounded-md border border-amber-500 p-3 text-sm" role="status">
              The published words changed after this draft was started. Publishing makes it say
              exactly what is shown here, so check that nothing newer is being undone.
            </p>
          )}
          {children}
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
          <>
            {confirm && (
              <div className="space-y-2 rounded-md border border-amber-500 p-3 text-sm">
                <p>{confirm.what}</p>
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="publish-confirm"
                    className="mt-0.5"
                    checked={ticked}
                    disabled={busy}
                    onCheckedChange={(checked) => setTicked(checked === true)}
                  />
                  <Label htmlFor="publish-confirm" className="leading-snug">
                    {confirm.label}
                  </Label>
                </div>
              </div>
            )}
            {withNote && (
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
          </>
        )}
        <SaveError failure={save.failure} />
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Keep editing
          </Button>
          <Button
            type="button"
            disabled={busy || problems.length > 0 || waiting}
            onClick={() => void publish()}
          >
            {busy ? 'Publishing…' : 'Publish'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
