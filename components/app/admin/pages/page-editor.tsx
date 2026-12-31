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
import { Monitor, Smartphone } from 'lucide-react';

import { DiscardDialog } from '@/components/app/admin/drafts/discard-dialog';
import { DraftHeader } from '@/components/app/admin/drafts/draft-header';
import { ReviewDialog } from '@/components/app/admin/drafts/review-dialog';
import { useDraftActions } from '@/components/app/admin/drafts/use-draft-actions';
import { VersionsDialog } from '@/components/app/admin/drafts/versions-dialog';
import { changedFields, Changes } from '@/components/app/admin/pages/changes';
import { PageCanvas } from '@/components/app/admin/pages/page-canvas';
import type { Screen } from '@/components/app/admin/pages/page-frame';
import { usePageDraft } from '@/components/app/admin/pages/use-page-draft';
import { Button } from '@/components/ui/button';
import { FieldHelp } from '@/components/ui/field-help';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { documentEditorPage } from '@/lib/app/content/admin/documents-endpoint';
import { contentAdminPage } from '@/lib/app/content/admin/endpoint';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import { PAGES_ADMIN_PAGE } from '@/lib/app/content/admin/pages-endpoint';
import type { PageDefinition, PageField, PageSurface } from '@/lib/app/content/page-definitions';
import {
  MAX_FIELD_LENGTH,
  tidyPageWords,
  tidyWords,
  wordProblems,
} from '@/lib/app/content/page-words';
import { cn } from '@/lib/utils';

/** When published words reach people: said before publishing, and after. */
const TAKES_EFFECT: Record<PageSurface, { before: string; after: string }> = {
  desktop: {
    before: 'Once published, the next visitor sees these words.',
    after: 'Published. This is what everyone sees now.',
  },
  app: {
    before: 'Once published, the App shows these words the next time it checks for new ones.',
    after: 'Published. The App shows this the next time it checks for new words.',
  },
  email: {
    before: 'Once published, the next email sent uses these words.',
    after: 'Published. This is what everyone sees now.',
  },
};

export function PageEditor({
  page,
  initialView,
}: {
  page: PageDefinition;
  initialView: PageEditorView;
}) {
  const isApp = page.surface === 'app';
  const draft = usePageDraft(page, initialView);
  const { source, view, words, type: keepTyped } = draft;
  const actions = useDraftActions(source, draft);
  const { typing } = actions;
  const [screen, setScreen] = useState<Screen>(isApp ? 'phone' : 'computer');
  const [active, setActive] = useState<string | null>(null);
  const [borrowed, setBorrowed] = useState(false);
  const list = useRef<HTMLElement>(null);
  const inputs = useRef(new Map<string, HTMLElement>());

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
      typing();
      keepTyped(key, value);
    },
    [keepTyped, typing]
  );
  const activateFromPage = useCallback((key: string) => {
    setActive(key);
    const input = inputs.current.get(key);
    if (list.current && input) scrollWithin(list.current, input);
  }, []);
  const showBorrowed = useCallback(() => setBorrowed(true), []);

  return (
    <div className="space-y-4">
      <DraftHeader
        back={{ href: PAGES_ADMIN_PAGE, label: 'All pages' }}
        title={page.name}
        about={page.when}
        draft={draft}
        actions={actions}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="The page" className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground text-sm">
              Click any outlined words and type. Enter starts a new paragraph.
            </p>
            {/* The App is only ever on a phone. */}
            {!isApp && (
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
            )}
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

      {actions.dialog === 'review' && view.draft && (
        <ReviewDialog
          source={source}
          view={view}
          draft={view.draft}
          description={TAKES_EFFECT[page.surface].before}
          problems={wordProblems(page, view.draft.words)}
          note
          onClose={actions.close}
          onPublished={(next) => actions.take(next, TAKES_EFFECT[page.surface].after)}
          onCloseAutoFocus={actions.returnFocus}
        >
          <Changes page={page} before={view.published} after={view.draft.words} />
        </ReviewDialog>
      )}
      {actions.dialog === 'versions' && (
        <VersionsDialog
          source={source}
          view={view}
          labelOf={(key) => page.fields.find((field) => field.key === key)?.label ?? key}
          restored={(then) => tidyPageWords(page, then)}
          differs={(now, then) => changedFields(page, now, then).length > 0}
          compare={(now, then) => <Changes page={page} before={now} after={then} />}
          onClose={actions.close}
          onRestored={(next, revision) =>
            actions.take(next, `Version ${revision} is in your draft. Review it to publish.`)
          }
          onCloseAutoFocus={actions.returnFocus}
        />
      )}
      <DiscardDialog name={page.name} actions={actions} />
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
          <Link
            href={
              borrow.document
                ? documentEditorPage(borrow.document)
                : contentAdminPage(borrow.collection)
            }
            className="underline"
          >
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
