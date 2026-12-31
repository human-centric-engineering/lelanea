'use client';

/**
 * One foundational document, edited (f-page-editor t-201): its words first,
 * where they are shown beside them, and its settings folded away.
 *
 * What is typed is kept as a draft every admin shares. Nothing anyone reads
 * changes until it is reviewed and published, and changed words in a document
 * people agree to are published only once a box says everyone will be asked to
 * agree again. The server refuses that too.
 */

import { useCallback, useMemo } from 'react';
import Link from 'next/link';

import { BlocksEditor } from '@/components/app/admin/content/blocks-editor';
import { FieldRow } from '@/components/app/admin/content/parts';
import { DocumentChanges, labelOfPart } from '@/components/app/admin/documents/document-changes';
import { documentDraftSource } from '@/components/app/admin/documents/document-source';
import { DiscardDialog } from '@/components/app/admin/drafts/discard-dialog';
import { DraftHeader } from '@/components/app/admin/drafts/draft-header';
import { ReviewDialog } from '@/components/app/admin/drafts/review-dialog';
import { useDraft } from '@/components/app/admin/drafts/use-draft';
import { useDraftActions } from '@/components/app/admin/drafts/use-draft-actions';
import { VersionsDialog } from '@/components/app/admin/drafts/versions-dialog';
import { Badge } from '@/components/ui/badge';
import { FieldHelp } from '@/components/ui/field-help';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  asksAgain,
  changedDocumentParts,
  documentProblems,
  tidyDocumentWords,
  type DocumentWords,
} from '@/lib/app/content/admin/document-draft';
import type { DocumentEditorView } from '@/lib/app/content/admin/document-editor';
import { contentAdminPage } from '@/lib/app/content/admin/endpoint';
import type { DocumentPlace } from '@/lib/app/content/admin/readers';
import { documentPlaceholders, tidyBlocks } from '@/lib/app/content/document-words';
import type { PageSurface } from '@/lib/app/content/page-definitions';

const CATEGORIES = [
  ['onboarding', 'Onboarding'],
  ['about', 'About'],
  ['legal', 'Legal'],
] as const;

export function DocumentEditor({ initialView }: { initialView: DocumentEditorView }) {
  const { id } = initialView;
  const name = initialView.published.title;
  const source = useMemo(() => documentDraftSource(id, name), [id, name]);
  const draft = useDraft(source, initialView);
  const actions = useDraftActions(source, draft);
  const { view, words, change } = draft;
  const { typing } = actions;

  const set = useCallback(
    <K extends keyof DocumentWords>(key: K, value: DocumentWords[K]) => {
      typing();
      change((current) => ({ ...current, [key]: value }));
    },
    [change, typing]
  );
  const locked = useMemo(
    () => new Map(view.lockedSections.map((entry) => [entry.section, entry.readers])),
    [view.lockedSections]
  );
  const values = useMemo(() => documentPlaceholders(tidyBlocks(words.blocks)), [words.blocks]);
  const askAgain = view.draft !== null && asksAgain(view, view.draft.words);

  return (
    <div className="space-y-4">
      <DraftHeader
        back={{ href: contentAdminPage('documents'), label: 'All documents' }}
        title={view.published.title}
        about={
          <>
            <code className="text-xs">{id}</code> · Version {view.version}.
            {view.requiresAcknowledgement && ' People agree to this before Lelanea opens for them.'}
          </>
        }
        draft={draft}
        actions={actions}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label="The words" className="min-w-0 space-y-4">
          <FieldRow
            id="document-title"
            label="Title"
            help="The document's title, wherever it is shown."
          >
            <Input
              id="document-title"
              value={words.title}
              onChange={(event) => set('title', event.target.value)}
            />
          </FieldRow>
          <FieldRow
            id="document-subtitle"
            label="Subtitle"
            help="Shown under the title. Leave empty for none."
          >
            <Input
              id="document-subtitle"
              value={words.subtitle}
              onChange={(event) => set('subtitle', event.target.value)}
            />
          </FieldRow>
          <WordsHelp view={view} />
          <BlocksEditor
            // The latest words are other words: start again, with no menu left open on the old ones.
            key={draft.accepted}
            idPrefix={`document-${id}`}
            blocks={words.blocks}
            locked={locked}
            onChange={(blocks) => set('blocks', blocks)}
          />
        </section>

        <aside className="space-y-6">
          <ShownIn places={view.shownIn} />
          <ValuesToFill values={values} />
          <Settings view={view} words={words} set={set} />
        </aside>
      </div>

      {actions.dialog === 'review' && view.draft && (
        <ReviewDialog
          source={source}
          view={view}
          draft={view.draft}
          description="Once published, this is what everyone reads, everywhere it is shown."
          problems={documentProblems(id, view.draft.words)}
          confirm={
            askAgain
              ? {
                  what: `People have agreed to version ${view.version} of this. Publishing makes it version ${view.draft.words.version || view.nextVersion}, and everyone is asked to agree to it before Lelanea opens for them again.`,
                  label: 'I understand that everyone will be asked to agree again.',
                }
              : undefined
          }
          onClose={actions.close}
          onPublished={(next) =>
            actions.take(
              next,
              next.version === view.version
                ? 'Published. This is what everyone sees now.'
                : `Published as version ${next.version}. This is what everyone sees now.`
            )
          }
          onCloseAutoFocus={actions.returnFocus}
        >
          <DocumentChanges
            before={view.published}
            after={view.draft.words}
            versionNow={view.version}
          />
        </ReviewDialog>
      )}
      {actions.dialog === 'versions' && (
        <VersionsDialog
          source={source}
          view={view}
          labelOf={labelOfPart}
          restored={(then) => tidyDocumentWords(then, view)}
          differs={(now, then) => changedDocumentParts(now, then).length > 0}
          compare={(now, then) => (
            <DocumentChanges before={now} after={then} versionNow={view.version} />
          )}
          onClose={actions.close}
          onRestored={(next, revision) =>
            actions.take(next, `Version ${revision} is in your draft. Review it to publish.`)
          }
          onCloseAutoFocus={actions.returnFocus}
        />
      )}
      <DiscardDialog name={source.name} actions={actions} />
    </div>
  );
}

function WordsHelp({ view }: { view: DocumentEditorView }) {
  return (
    <div className="text-muted-foreground space-y-1 text-xs">
      <h3 className="text-foreground text-sm font-medium">Words</h3>
      <p>
        Type straight into the text. Enter starts a new paragraph, Shift+Enter breaks a line within
        one, and Backspace at the start of a paragraph joins it to the one above. A blank line left
        inside a paragraph starts a new one once it is saved. The ⋮ beside a block changes its type,
        moves it or removes it.
      </p>
      <div className="flex items-start gap-1">
        <p>
          The labelled lines between blocks are <strong>sections</strong>: named passages a page can
          show on its own.
        </p>
        <FieldHelp title="Sections" ariaLabel="About sections" contentClassName="w-96">
          <p>
            A section is a named run of blocks inside a document. A page that shows only part of a
            document asks for that passage by its section name, so it always shows the words
            published here.
          </p>
          <p className="mt-2">
            A section marked <strong>in use</strong> is one a page asks for. You can edit its words
            and add, move or remove blocks inside it, but its name can’t change and it can’t be left
            empty. Any other section is only a label, to rename or remove freely.
          </p>
          <p className="mt-2">
            To rename a section, click its name. To start a new one, open the ⋮ beside the block it
            should begin at and choose “Start a new section here”. It runs to the next section line.
            Moving a block across a section line moves it into that section.
          </p>
        </FieldHelp>
      </div>
      {view.lockedSections.length > 0 && (
        <p>
          Sections that must stay:{' '}
          {view.lockedSections
            .map((entry) => `${entry.section} (${entry.readers.join(', ')})`)
            .join('; ')}
          .
        </p>
      )}
    </div>
  );
}

const PLACES: Record<PageSurface, { title: string; none: string }> = {
  desktop: { title: 'Desktop (web)', none: 'No page of the website shows it.' },
  app: { title: 'App', none: 'No App screen shows it yet.' },
  email: { title: 'Emails', none: 'No email shows it.' },
};

function ShownIn({ places }: { places: readonly DocumentPlace[] }) {
  return (
    <section aria-labelledby="shown-in" className="space-y-2 text-sm">
      <h3 id="shown-in" className="font-medium">
        Shown in
      </h3>
      {(['desktop', 'app', 'email'] as const).map((surface) => {
        const here = places.filter((place) => place.surface === surface);
        return (
          <div key={surface}>
            <h4 className="text-muted-foreground text-xs font-medium">{PLACES[surface].title}</h4>
            {here.length === 0 ? (
              <p className="text-muted-foreground">{PLACES[surface].none}</p>
            ) : (
              <ul className="space-y-1">
                {here.map((place) => (
                  <li key={place.name}>
                    {place.href === null ? (
                      place.name
                    ) : (
                      <Link href={place.href} target="_blank" className="underline">
                        {place.name}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </Link>
                    )}
                    {place.note && (
                      <span className="text-muted-foreground block text-xs">{place.note}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Found in the words, so there is nothing here to type or get wrong. */
function ValuesToFill({ values }: { values: readonly string[] }) {
  const named = values.includes('{{first_name}}');
  const open = values.filter((value) => !value.startsWith('{{'));
  return (
    <section aria-labelledby="values-to-fill" className="space-y-2 text-sm">
      <div className="flex items-center gap-1">
        <h3 id="values-to-fill" className="font-medium">
          Values to fill in
        </h3>
        <FieldHelp title="Values to fill in">
          Anything in square brackets is a value still to be written, and readers see the brackets.
          [First Name] is different: it becomes the reader’s own name, or is left out where nobody
          is signed in. This list is read from the words.
        </FieldHelp>
      </div>
      {open.length === 0 && !named && <p className="text-muted-foreground">None.</p>}
      {named && <p className="text-muted-foreground">[First Name] becomes the reader’s name.</p>}
      {open.length > 0 && (
        <>
          <p className="text-muted-foreground">Still to be written:</p>
          <ul className="space-y-1">
            {open.map((value) => (
              <li key={value}>
                <Badge variant="outline">{value}</Badge>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Settings({
  view,
  words,
  set,
}: {
  view: DocumentEditorView;
  words: DocumentWords;
  set: <K extends keyof DocumentWords>(key: K, value: DocumentWords[K]) => void;
}) {
  return (
    <details className="rounded-md border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Settings</summary>
      <div className="mt-3 space-y-4">
        <FieldRow
          id="document-category"
          label={labelOfPart('category')}
          help="Legal documents are never given to the AI to quote. The others are part of what it knows."
        >
          <Select
            value={words.category}
            onValueChange={(value) => {
              const known = CATEGORIES.find(([category]) => category === value);
              if (known) set('category', known[0]);
            }}
          >
            <SelectTrigger id="document-category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldRow>
        <FieldRow
          id="document-surface"
          label={labelOfPart('surface')}
          help="A name the App can recognise this document by, for example first_run_welcome. Changing it can hide the document from a screen that looks for the old one."
        >
          <Input
            id="document-surface"
            value={words.surface}
            onChange={(event) => set('surface', event.target.value)}
          />
        </FieldRow>
        <FieldRow
          id="document-style"
          label={labelOfPart('renderStyle')}
          help={
            <>
              Leave empty for ordinary prose. <code>cadence</code> shows each paragraph on a line of
              its own, as the welcome is written.
            </>
          }
        >
          <Input
            id="document-style"
            value={words.renderStyle}
            onChange={(event) => set('renderStyle', event.target.value)}
          />
        </FieldRow>
        <FieldRow
          id="document-note"
          label={labelOfPart('renderNote')}
          help="A note about the layout for whoever builds a screen that shows this. Readers never see it."
        >
          <Input
            id="document-note"
            value={words.renderNote}
            onChange={(event) => set('renderNote', event.target.value)}
          />
        </FieldRow>
        <FieldRow
          id="document-version"
          label={labelOfPart('version')}
          help={
            view.requiresAcknowledgement
              ? `What people agree to. Leave it empty: changed words become version ${view.nextVersion} by themselves. Type a label only to choose a different one, and never one it has had before.`
              : 'A label for this version of the document. Leave it empty to keep the one it has.'
          }
        >
          <Input
            id="document-version"
            value={words.version}
            placeholder={`${view.version} now`}
            onChange={(event) => set('version', event.target.value)}
          />
        </FieldRow>
      </div>
    </details>
  );
}
