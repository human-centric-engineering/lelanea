/** What changed in a document, part by part (f-page-editor t-201). */

import type { ReactNode } from 'react';

import { diffBlocks, sectionNames } from '@/components/app/admin/documents/document-diff';
import { WordChanges } from '@/components/app/admin/drafts/word-changes';
import { changedDocumentParts, type DocumentWords } from '@/lib/app/content/admin/document-draft';
import { mayStayAsStored, withBlockMergeFields } from '@/lib/app/content/document-words';

/** Every part a version can record as changed, as the editor calls it. */
const LABELS: Record<string, string> = {
  title: 'Title',
  subtitle: 'Subtitle',
  blocks: 'Words',
  category: 'Category',
  surface: 'Name for the App',
  renderStyle: 'Layout',
  renderNote: 'Layout note',
  version: 'Version label',
  placeholders: 'Values to fill in',
  position: 'Place in the list',
  locale: 'Language',
  requiresAcknowledgement: 'Whether people agree to it',
};

export const labelOfPart = (part: string) => LABELS[part] ?? part;

export function DocumentChanges({
  before,
  after,
  versionNow,
}: {
  before: DocumentWords;
  after: DocumentWords;
  /** The published version label, which an unchanged draft leaves empty. */
  versionNow: string;
}) {
  const changed = changedDocumentParts(before, after);
  const settings = changed.filter((part) => part !== 'blocks');
  const text = (words: DocumentWords, part: string) => {
    const value = words[part as Exclude<keyof DocumentWords, 'blocks'>];
    return part === 'version' ? value || versionNow : value;
  };
  return (
    <dl className="space-y-4">
      {settings.map((part) => (
        <Part key={part} label={labelOfPart(part)}>
          <WordChanges before={text(before, part)} after={text(after, part)} />
        </Part>
      ))}
      {changed.includes('blocks') && <BlockChanges before={before} after={after} />}
    </dl>
  );
}

function BlockChanges({ before, after }: { before: DocumentWords; after: DocumentWords }) {
  const parts = diffBlocks(before.blocks, after.blocks);
  const from = sectionNames(before.blocks);
  const to = sectionNames(after.blocks);
  // `[First Name]` stored as text reads the same as the field that is filled in.
  const nameFilledIn = !mayStayAsStored(before.blocks) && mayStayAsStored(after.blocks);
  const more = changedDocumentParts(
    { ...before, blocks: withBlockMergeFields(before.blocks) },
    after
  ).includes('blocks');
  const wordsChanged = parts.some((part) => part.kind === 'changed');
  return (
    <>
      {wordsChanged && (
        <Part label={labelOfPart('blocks')}>
          <div className="space-y-3">
            {parts.map((part, index) =>
              part.kind === 'gap' ? (
                <p key={index} className="text-muted-foreground text-xs">
                  … the same as before …
                </p>
              ) : (
                <p key={index}>
                  {part.kind === 'same' ? (
                    part.text
                  ) : (
                    <WordChanges before={part.before} after={part.after} />
                  )}
                </p>
              )
            )}
          </div>
        </Part>
      )}
      {nameFilledIn && (
        <Part label="The reader’s name">
          [First Name] was only text, so readers saw it as typed. Now their first name is filled in.
        </Part>
      )}
      {from !== to && (
        <Part label="Sections, in order">
          <WordChanges before={from} after={to} />
        </Part>
      )}
      {!wordsChanged && from === to && more && (
        <Part label="Sections">A section starts or ends in a different place.</Part>
      )}
    </>
  );
}

function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="mt-1 rounded-md border p-3 text-sm leading-relaxed break-words whitespace-pre-wrap">
        {children}
      </dd>
    </div>
  );
}
