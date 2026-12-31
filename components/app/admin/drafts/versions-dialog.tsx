'use client';

/** Every published version, compared and restored (f-page-editor t-200, t-201). */

import { useEffect, useState, type ReactNode } from 'react';

import { send } from '@/components/app/admin/content/client';
import type { DraftSource, DraftView } from '@/components/app/admin/drafts/use-draft';
import { SaveError } from '@/components/forms/form-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClientDate } from '@/components/ui/client-date';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { RevisionEntry } from '@/lib/app/content/admin/shared';
import { useSaveFailure } from '@/lib/hooks/use-save-failure';

/** A past version. A page's has a note; a document's has the label people agreed to. */
export interface VersionEntry<W> extends RevisionEntry<W> {
  note?: string | null;
  version?: string;
}

export function VersionsDialog<W, V extends DraftView<W>>({
  source,
  view,
  labelOf,
  restored,
  differs: differ,
  compare,
  onClose,
  onRestored,
  onCloseAutoFocus,
}: {
  source: DraftSource<W, V>;
  view: V;
  /** A changed part's name, as the editor calls it. */
  labelOf: (part: string) => string;
  /** An old version's words as restoring them would keep them. */
  restored: (then: W) => W;
  /** Whether restoring this would change anything. */
  differs: (now: W, then: W) => boolean;
  /** What restoring `then` over `now` would change. */
  compare: (now: W, then: W) => ReactNode;
  onClose: () => void;
  /** Where the keyboard goes back to. */
  onCloseAutoFocus: (event: Event) => void;
  onRestored: (view: V, revision: number) => void;
}) {
  const [versions, setVersions] = useState<VersionEntry<W>[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const save = useSaveFailure({ fallback: 'That version was not restored. Try again.' });

  useEffect(() => {
    let gone = false;
    void send<{ versions: VersionEntry<W>[] }>('GET', source.endpoints.history).then((result) => {
      if (gone) return;
      if (result.ok) setVersions(result.data.versions);
      else setLoadError(result.message);
    });
    return () => {
      gone = true;
    };
  }, [source]);

  async function restore(revision: number) {
    setBusy(true);
    save.clear();
    const result = await send<Record<string, V>>('POST', source.endpoints.restore, {
      revision,
      draft: view.draft && { id: view.draft.id, version: view.draft.version },
    });
    setBusy(false);
    if (result.ok) onRestored(result.data[source.answer], revision);
    else save.show(result.message);
  }

  return (
    // Not closed while restoring: words typed meanwhile would be replaced by the answer.
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent
        className="flex max-h-[90vh] max-w-3xl flex-col"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Versions of {source.name}</DialogTitle>
          <DialogDescription>
            Newest first. Restoring one puts its words into your draft, for you to review and
            publish.
            {view.draft ? ' It replaces the changes in your draft now.' : ''}
          </DialogDescription>
        </DialogHeader>
        <SaveError failure={save.failure} />
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {loadError !== null && (
            <p role="alert" className="text-sm">
              {loadError}
            </p>
          )}
          {versions === null && loadError === null && (
            <p className="text-muted-foreground text-sm">Loading…</p>
          )}
          <ol className="space-y-3">
            {versions?.map((entry) => {
              const current = entry.revision === view.revision;
              const words = restored(entry.snapshot);
              const differs = differ(view.published, words);
              const expanded = open === entry.revision;
              return (
                <li key={entry.revision} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">Version {entry.revision}</span>
                    {entry.version !== undefined && (
                      <Badge variant="outline">Labelled {entry.version}</Badge>
                    )}
                    {current && <Badge>Published now</Badge>}
                    <span className="text-muted-foreground">
                      <ClientDate date={entry.changedAt} showTime /> ·{' '}
                      {entry.origin === 'seed'
                        ? entry.revision === 1
                          ? 'as first written'
                          : 'changed by an update to Lelanea'
                        : (entry.editorEmail ?? 'an admin whose account is gone')}
                    </span>
                  </div>
                  {entry.note && <p className="mt-1">“{entry.note}”</p>}
                  {entry.revision > 1 && (
                    <p className="text-muted-foreground mt-1">
                      Changed: {entry.changedFields.map(labelOf).join(', ')}
                    </p>
                  )}
                  {!current && !differs && (
                    <p className="text-muted-foreground mt-1">
                      Says the same as what is published now.
                    </p>
                  )}
                  {!current && differs && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-expanded={expanded}
                        onClick={() => setOpen(expanded ? null : entry.revision)}
                      >
                        {expanded ? 'Hide comparison' : 'Compare with now'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => void restore(entry.revision)}
                      >
                        Restore to draft
                      </Button>
                    </div>
                  )}
                  {expanded && (
                    <div className="mt-3">
                      <p className="text-muted-foreground mb-2">
                        What restoring it would add and remove:
                      </p>
                      {compare(view.published, words)}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </DialogContent>
    </Dialog>
  );
}
