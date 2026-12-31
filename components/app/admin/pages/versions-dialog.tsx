'use client';

/** Every published version of a page, compared and restored (f-page-editor t-200). */

import { useEffect, useState } from 'react';

import { Changes, changedFields } from '@/components/app/admin/pages/changes';
import { send } from '@/components/app/admin/content/client';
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
import type { PageEditorView, PageRevisionEntry } from '@/lib/app/content/admin/page-editor';
import { pageHistoryEndpoint, pageRestoreEndpoint } from '@/lib/app/content/admin/pages-endpoint';
import type { PageDefinition } from '@/lib/app/content/page-definitions';
import { useSaveFailure } from '@/lib/hooks/use-save-failure';

export function VersionsDialog({
  page,
  view,
  onClose,
  onRestored,
  onCloseAutoFocus,
}: {
  page: PageDefinition;
  view: PageEditorView;
  onClose: () => void;
  /** Where the keyboard goes back to. */
  onCloseAutoFocus: (event: Event) => void;
  onRestored: (view: PageEditorView, revision: number) => void;
}) {
  const [versions, setVersions] = useState<PageRevisionEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const save = useSaveFailure({ fallback: 'That version was not restored. Try again.' });

  useEffect(() => {
    let gone = false;
    void send<{ versions: PageRevisionEntry[] }>('GET', pageHistoryEndpoint(page.id)).then(
      (result) => {
        if (gone) return;
        if (result.ok) setVersions(result.data.versions);
        else setLoadError(result.message);
      }
    );
    return () => {
      gone = true;
    };
  }, [page.id]);

  async function restore(revision: number) {
    setBusy(true);
    save.clear();
    const result = await send<{ page: PageEditorView }>('POST', pageRestoreEndpoint(page.id), {
      revision,
      draft: view.draft && { id: view.draft.id, version: view.draft.version },
    });
    setBusy(false);
    if (result.ok) onRestored(result.data.page, revision);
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
          <DialogTitle>Versions of {page.name}</DialogTitle>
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
              const differs = changedFields(page, view.published, entry.snapshot).length > 0;
              const expanded = open === entry.revision;
              return (
                <li key={entry.revision} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">Version {entry.revision}</span>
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
                  {entry.note !== null && <p className="mt-1">“{entry.note}”</p>}
                  {entry.revision > 1 && (
                    <p className="text-muted-foreground mt-1">
                      Changed:{' '}
                      {entry.changedFields
                        .map((key) => page.fields.find((field) => field.key === key)?.label ?? key)
                        .join(', ')}
                    </p>
                  )}
                  {!current && !differs && (
                    <p className="text-muted-foreground mt-1">
                      Says the same as the page does now.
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
                      <Changes page={page} before={view.published} after={entry.snapshot} />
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
