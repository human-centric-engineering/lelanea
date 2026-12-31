'use client';

/**
 * One page, edited (f-page-editor t-200): the real page to type on, a list of
 * every one of its words beside it, and review, publish and versions.
 *
 * The list is the same words by name. It is how words that are not on the page
 * (a search description) are reached, and how the editor works by keyboard and
 * on a phone.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, History, Monitor, Smartphone } from 'lucide-react';

import { send } from '@/components/app/admin/content/client';
import { PageCanvas } from '@/components/app/admin/pages/page-canvas';
import type { Screen } from '@/components/app/admin/pages/page-frame';
import { ReviewDialog } from '@/components/app/admin/pages/review-dialog';
import { usePageDraft, type DraftStatus } from '@/components/app/admin/pages/use-page-draft';
import { VersionsDialog } from '@/components/app/admin/pages/versions-dialog';
import { FormError, SaveError } from '@/components/forms/form-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldHelp } from '@/components/ui/field-help';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { contentAdminPage } from '@/lib/app/content/admin/endpoint';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import {
  pageDiscardEndpoint,
  pageEndpoint,
  PAGES_ADMIN_PAGE,
} from '@/lib/app/content/admin/pages-endpoint';
import type { PageDefinition, PageField } from '@/lib/app/content/page-definitions';
import { MAX_FIELD_LENGTH, tidyWords } from '@/lib/app/content/page-words';
import { useSaveFailure } from '@/lib/hooks/use-save-failure';
import { cn } from '@/lib/utils';

const STATUS: Record<DraftStatus, string> = {
  saved: 'Draft saved. Not published yet.',
  saving: 'Saving your draft…',
  waiting: 'Saving your draft…',
  failed: 'Your last changes are not saved.',
};

export function PageEditor({
  page,
  initialView,
}: {
  page: PageDefinition;
  initialView: PageEditorView;
}) {
  const save = useSaveFailure({ fallback: 'That did not work. Try again.' });
  const draft = usePageDraft(page, initialView);
  const { view, words, status, type: keepTyped } = draft;
  const { clear: clearFailure } = save;
  const [screen, setScreen] = useState<Screen>('computer');
  const [active, setActive] = useState<string | null>(null);
  const [borrowed, setBorrowed] = useState(false);
  const [dialog, setDialog] = useState<'review' | 'versions' | 'discard' | null>(null);
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLElement>(null);
  const inputs = useRef(new Map<string, HTMLElement>());
  const opener = useRef<HTMLButtonElement | null>(null);
  const versionsButton = useRef<HTMLButtonElement>(null);

  const over = useMemo(
    () =>
      new Set(
        page.fields
          .filter((field) => tidyWords(field, words[field.key]).length > field.room)
          .map((field) => field.key)
      ),
    [page, words]
  );

  const type = useCallback(
    (key: string, value: string) => {
      setSaid('');
      clearFailure();
      keepTyped(key, value);
    },
    [clearFailure, keepTyped]
  );
  const activateFromPage = useCallback((key: string) => {
    setActive(key);
    const input = inputs.current.get(key);
    if (list.current && input) scrollWithin(list.current, input);
  }, []);
  const showBorrowed = useCallback(() => setBorrowed(true), []);

  async function openAfterSaving(
    next: 'review' | 'versions' | 'discard',
    button: HTMLButtonElement
  ) {
    opener.current = button;
    save.clear();
    const kept = await draft.flush();
    // Typed back to what is published, there is no draft left to review or
    // discard. Asking for the dialog anyway would open it at the next save.
    if (kept && (next === 'versions' || kept.draft)) setDialog(next);
  }

  /**
   * Back to the button that opened the dialog. Publishing and discarding take
   * that button away, and then Versions, which is always there, is next to it.
   */
  function returnFocus(event: Event) {
    event.preventDefault();
    const button = opener.current;
    (button?.isConnected && !button.disabled ? button : versionsButton.current)?.focus();
  }

  async function discard() {
    if (!view.draft) return;
    setBusy(true);
    const result = await send<{ page: PageEditorView }>(
      'DELETE',
      pageDiscardEndpoint(page.id, view.draft)
    );
    setBusy(false);
    setDialog(null);
    if (result.ok) take(result.data.page, 'Draft discarded. This is what is published.');
    else save.show(result.message);
  }

  async function reload() {
    save.clear();
    // A save answered after this read would put the old words back.
    await draft.stop();
    const result = await send<{ page: PageEditorView }>('GET', pageEndpoint(page.id));
    if (result.ok) take(result.data.page, 'These are the latest words.');
    else {
      save.show(result.message);
      void draft.flush();
    }
  }

  function take(next: PageEditorView, message: string) {
    save.clear();
    draft.accept(next);
    setDialog(null);
    setSaid(message);
  }

  const hasDraft = view.draft !== null || status !== 'saved';

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Link
          href={PAGES_ADMIN_PAGE}
          className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          All pages
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{page.name}</h2>
            <p className="text-muted-foreground text-sm">{page.when}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              ref={versionsButton}
              type="button"
              variant="ghost"
              size="sm"
              onClick={(event) => void openAfterSaving('versions', event.currentTarget)}
            >
              <History className="mr-1 h-4 w-4" aria-hidden />
              Versions
            </Button>
            {hasDraft && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={(event) => void openAfterSaving('discard', event.currentTarget)}
              >
                Discard draft
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!hasDraft}
              onClick={(event) => void openAfterSaving('review', event.currentTarget)}
            >
              Review and publish
            </Button>
          </div>
        </div>
        {/* A div: a badge and a list are not allowed inside a paragraph. */}
        <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
          <Badge variant={hasDraft ? 'default' : 'outline'}>
            {hasDraft ? 'Draft' : 'Published'}
          </Badge>
          <span className="text-muted-foreground">
            {said || (hasDraft ? STATUS[status] : 'What you see is what everyone sees.')}
          </span>
        </div>
        {/* A save nobody pressed a button for: said, without taking the keyboard. */}
        {draft.problem !== null && (
          <div role="alert">
            <FormError message={draft.problem} />
          </div>
        )}
        <SaveError failure={save.failure} />
        {draft.problem !== null && !draft.refused && (
          <Button type="button" variant="outline" size="sm" onClick={() => void draft.flush()}>
            Save again
          </Button>
        )}
        {(draft.refused || (save.failure && draft.problem === null)) && (
          <Button type="button" variant="outline" size="sm" onClick={() => void reload()}>
            Show the latest words
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="The page" className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground text-sm">
              Click any outlined words and type. Enter starts a new paragraph.
            </p>
            <div role="group" aria-label="Show it on" className="flex gap-1">
              {(
                [
                  ['computer', 'Computer', Monitor],
                  ['phone', 'Phone', Smartphone],
                ] as const
              ).map(([value, label, Icon]) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={screen === value ? 'secondary' : 'ghost'}
                  aria-pressed={screen === value}
                  onClick={() => setScreen(value)}
                >
                  <Icon className="mr-1 h-4 w-4" aria-hidden />
                  {label}
                </Button>
              ))}
            </div>
          </div>
          {borrowed && page.borrows.length > 0 && (
            <div className="rounded-md border p-3 text-sm" role="status">
              Those words are shared with other places, so they are edited on their own:{' '}
              <BorrowedLinks page={page} />
            </div>
          )}
          <PageCanvas
            page={page}
            screen={screen}
            words={words}
            accepted={draft.accepted}
            active={active}
            over={over}
            onType={type}
            onActive={activateFromPage}
            onBorrowed={showBorrowed}
            className={cn(
              'h-[60vh] rounded-lg border lg:h-[calc(100vh-16rem)]',
              screen === 'phone' && 'mx-auto max-w-[390px]'
            )}
          />
        </section>

        <section
          ref={list}
          aria-label="All the words"
          className="space-y-4 lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto lg:p-1"
        >
          <h3 className="text-sm font-semibold">All the words</h3>
          {page.fields.map((field) => (
            <WordsField
              key={field.key}
              field={field}
              value={words[field.key]}
              active={active === field.key}
              onFocus={() => setActive(field.key)}
              onChange={(value) => type(field.key, value)}
              register={(element) => {
                if (element) inputs.current.set(field.key, element);
                else inputs.current.delete(field.key);
              }}
            />
          ))}
          {page.borrows.length > 0 && (
            <div className="text-muted-foreground border-t pt-3 text-sm">
              <p className="text-foreground font-medium">Edited somewhere else</p>
              <BorrowedLinks page={page} />
            </div>
          )}
        </section>
      </div>

      {dialog === 'review' && view.draft && (
        <ReviewDialog
          page={page}
          view={view}
          draft={view.draft}
          onClose={() => setDialog(null)}
          onPublished={(next) => take(next, 'Published. This is what everyone sees now.')}
          onCloseAutoFocus={returnFocus}
        />
      )}
      {dialog === 'versions' && (
        <VersionsDialog
          page={page}
          view={view}
          onClose={() => setDialog(null)}
          onRestored={(next, revision) =>
            take(next, `Version ${revision} is in your draft. Review it to publish.`)
          }
          onCloseAutoFocus={returnFocus}
        />
      )}
      <Dialog
        open={dialog === 'discard'}
        onOpenChange={(open) => !open && !busy && setDialog(null)}
      >
        <DialogContent onCloseAutoFocus={returnFocus}>
          <DialogHeader>
            <DialogTitle>Discard the draft of {page.name}?</DialogTitle>
            <DialogDescription>
              Every change since it was last published goes, including any made by another admin.
              What is published stays as it is.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDialog(null)}>
              Keep the draft
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void discard()}
            >
              Discard draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Bring an input into view by moving the list, never the screen: on a narrow
 * one the list is not a scroll area, this does nothing, and the words being
 * typed on the page stay in view.
 */
function scrollWithin(area: HTMLElement, element: HTMLElement) {
  const room = area.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  if (box.top < room.top) area.scrollTop += box.top - room.top;
  else if (box.bottom > room.bottom) area.scrollTop += box.bottom - room.bottom;
}

function BorrowedLinks({ page }: { page: PageDefinition }) {
  return (
    <ul className="mt-1 space-y-1">
      {page.borrows.map((borrow) => (
        <li key={borrow.what}>
          <Link href={contentAdminPage(borrow.collection)} className="underline">
            {borrow.what}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function WordsField({
  field,
  value,
  active,
  onFocus,
  onChange,
  register,
}: {
  field: PageField;
  value: string;
  active: boolean;
  onFocus: () => void;
  onChange: (value: string) => void;
  register: (element: HTMLElement | null) => void;
}) {
  const id = `words-${field.key}`;
  const used = tidyWords(field, value).length;
  const left = field.room - used;
  const shared = {
    id,
    value,
    maxLength: MAX_FIELD_LENGTH,
    onFocus,
    'aria-describedby': `${id}-room`,
    'aria-invalid': left < 0 || undefined,
  };
  return (
    <div
      ref={register}
      className={cn('space-y-1.5 rounded-md p-2', active && 'bg-blue-600/5 ring-2 ring-blue-600')}
    >
      <div className="flex items-center gap-1">
        <Label htmlFor={id}>{field.label}</Label>
        <FieldHelp title={field.label}>
          {field.offPage ? `${field.offPage} ` : ''}
          {field.shape === 'text'
            ? 'Leave a blank line to start a new paragraph. '
            : 'This is a single line. '}
          {field.plain ? '' : 'Put ** on each side of words to make them bold. '}
          {field.firstName ? 'Type [First Name] where the reader’s name goes. ' : ''}
          Its place holds {field.room} characters.
        </FieldHelp>
      </div>
      {field.offPage && <p className="text-muted-foreground text-xs">{field.offPage}</p>}
      {field.shape === 'line' ? (
        <Input {...shared} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <Textarea {...shared} rows={5} onChange={(event) => onChange(event.target.value)} />
      )}
      <div id={`${id}-room`} className="space-y-1">
        <div className="bg-muted h-1 overflow-hidden rounded-full" aria-hidden>
          <div
            className={cn(
              'h-full',
              left < 0 ? 'bg-red-600' : left < field.room * 0.1 ? 'bg-amber-500' : 'bg-emerald-600'
            )}
            style={{ width: `${Math.min(100, (used / field.room) * 100)}%` }}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          {left < 0
            ? `Too long for its place by ${-left} characters.`
            : `Room for ${left} more characters.`}
        </p>
      </div>
    </div>
  );
}
