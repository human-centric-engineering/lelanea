/**
 * Who reads each piece of content (f-content-seeds t-91).
 *
 * The admin names these before a removal is confirmed, and refuses one where a
 * surface would break. A surface that selects a document or a section by a
 * name written in code cannot be told it is gone: it throws at render
 * (`requireDocument`, `MissingSectionError`), so what code selects by is
 * guarded here rather than warned about.
 *
 * **Kept honest by tests, not by memory.**
 * `tests/unit/lib/app/content/admin/readers.test.ts` works out from the code
 * which file shows which document and fails on any difference from what is
 * listed here, and checks every section key the seed writes has an entry. A
 * reader added in code without a line here is a test failure, not a silent loss
 * of the guard.
 *
 * No database, no server imports: the editor's client components read these
 * to say, beside the button, why a delete is not offered.
 */

import { withParagraphs } from '@/lib/app/content/document-words';
import {
  PAGE_DEFINITIONS,
  type PageDefinition,
  type PageSurface,
} from '@/lib/app/content/page-definitions';
import type { StoredDocumentBlock } from '@/lib/app/content/schemas';
import { ONBOARDING_READS, READ_PATH_PREFIX } from '@/lib/app/onboarding/first-run';

/** The public content API, which a native client reads as well as the web. */
export const PUBLIC_DOCUMENTS_API = 'the public content API (/api/v1/app/content/documents)';

/** Somewhere a document is shown. */
export interface DocumentPlace {
  /** `desktop` is the website, signed in or not. */
  surface: PageSurface;
  name: string;
  /** Where to open it, or null for something that cannot be opened again. */
  href: string | null;
  /** Said beside the name: when it is shown there, or which part of it is. */
  note?: string;
}

interface PlaceEntry extends DocumentPlace {
  documents: readonly string[];
}

/**
 * Where each document is shown, by the file that shows it. A path cannot be
 * read out of the code while it runs, so this is a list, and
 * `tests/unit/lib/app/content/admin/readers.test.ts` works the same thing out
 * from the code: a file that shows a document and is not here, a document
 * listed that the file does not show, or an address the file does not answer
 * fails it. The data page comes from what `page-definitions.ts` says it borrows.
 */
export const PLACES_BY_FILE: Readonly<Record<string, PlaceEntry>> = {
  'components/app/onboarding/heart-view.tsx': {
    surface: 'desktop',
    name: 'The Heart Behind Lelanea, the second screen after joining',
    href: null,
    note: 'Opened from it, under the name that page gives it. Its own title is not shown there.',
    documents: [...ONBOARDING_READS, 'disclaimer', 'terms_of_use'],
  },
  'components/app/onboarding/invitation-view.tsx': {
    surface: 'desktop',
    name: 'The Invitation, the first screen after joining',
    href: null,
    note: 'Opened from a link on it. Lelañea’s narration reads these words, so changing them leaves the recording saying the old ones.',
    documents: ['the_initiation'],
  },
  'app/(public)/lelanea/page.tsx': {
    surface: 'desktop',
    name: 'The Lelañea page',
    href: '/lelanea',
    documents: ['the_heart_behind_lelanea', 'about_the_creator', 'the_lineage_of_lelanea'],
  },
  'app/(public)/mission/page.tsx': {
    surface: 'desktop',
    name: 'The mission page',
    href: '/mission',
    documents: ['the_mission'],
  },
  'app/(lelanea)/app/read/[id]/page.tsx': {
    surface: 'desktop',
    name: 'Its own page for members, opened from the resources drawer',
    href: `${READ_PATH_PREFIX}/[id]`,
    note: 'Under its card’s title on The Heart Behind Lelanea, not its own.',
    documents: ONBOARDING_READS,
  },
  'app/(gate)/app/begin/page.tsx': {
    surface: 'desktop',
    name: 'What people agree to before Lelanea opens',
    href: '/app/begin',
    documents: ['disclaimer', 'terms_of_use'],
  },
  'app/(public)/disclaimer/page.tsx': {
    surface: 'desktop',
    name: 'The disclaimer page',
    href: '/disclaimer',
    documents: ['disclaimer'],
  },
  'app/(public)/terms/page.tsx': {
    surface: 'desktop',
    name: 'The terms page',
    href: '/terms',
    documents: ['terms_of_use'],
  },
};

const BORROWING_PAGES: readonly PageDefinition[] = PAGE_DEFINITIONS;

/** Everywhere one document is shown: website pages, App screens and emails. */
export function documentPlaces(id: string): DocumentPlace[] {
  const whole = Object.values(PLACES_BY_FILE)
    .filter((place) => place.documents.includes(id))
    .map(({ documents: _documents, href, ...place }) => ({
      ...place,
      href: href?.replace('[id]', id) ?? null,
    }));
  const borrowed = BORROWING_PAGES.filter((page) =>
    page.borrows.some((borrow) => borrow.document === id && !borrow.whole)
  ).map((page) => ({
    surface: page.surface,
    name: page.name,
    href: page.path ?? null,
    note: 'Shows some of its sections, not all of it.',
  }));
  return [...whole, ...borrowed];
}

/**
 * The surfaces that render each document by id, as a refused removal names
 * them. A document with any cannot be deleted, only edited.
 */
export const DOCUMENT_READERS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  [
    ...new Set([
      ...Object.values(PLACES_BY_FILE).flatMap((place) => place.documents),
      ...BORROWING_PAGES.flatMap((page) =>
        page.borrows.flatMap((borrow) => (borrow.document ? [borrow.document] : []))
      ),
    ]),
  ].map((id) => [
    id,
    [
      ...documentPlaces(id).map(({ name, href }) => (href ? `${name} (${href})` : name)),
      PUBLIC_DOCUMENTS_API,
    ],
  ])
);

/** One section key a surface selects by. */
export interface SectionReader {
  document: string;
  section: string;
  readers: readonly string[];
  /** The surface reads the section's heading too, so it must keep one. */
  needsHeading?: boolean;
}

/**
 * Every section key code selects by. Removing or renaming one of these breaks
 * the named surface at render, so the editor refuses both and says which file
 * would have to change with it. A key nothing here names is free to edit.
 *
 * Only the data page selects by key since t-199: the home page and the emails
 * own their words (`page-definitions.ts`). The keys they used are still on the
 * stored blocks, and nothing reads them.
 */
export const SECTION_READERS: readonly SectionReader[] = [
  { document: 'disclaimer', section: 'purpose', readers: ['the data page (/data)'] },
  { document: 'disclaimer', section: 'purpose_limits', readers: ['the data page (/data)'] },
  { document: 'disclaimer', section: 'is_not', readers: ['the data page (/data)'] },
  { document: 'disclaimer', section: 'is_not_context', readers: ['the data page (/data)'] },
  {
    document: 'disclaimer',
    section: 'coaching',
    readers: ['the data page (/data)'],
    needsHeading: true,
  },
  {
    document: 'disclaimer',
    section: 'crisis',
    readers: ['the data page (/data)'],
    needsHeading: true,
  },
];

/** The sections of one document that code selects by. */
export function sectionReadersOf(documentId: string): readonly SectionReader[] {
  return SECTION_READERS.filter((entry) => entry.document === documentId);
}

/** Whether a reader would see anything of this: a value left out for want of a name is not words. */
const hasWords = (text: string) => /[\p{L}\p{N}]/u.test(text.replaceAll('{{first_name}}', ''));

/**
 * Why these blocks would break a surface, or null: what to put back in each
 * section code selects by. Each must have words under it, since every reader
 * shows them and `selectSectionText` throws without any, and a heading where
 * the reader shows that too.
 */
export function brokenSections(
  documentId: string,
  blocks: readonly StoredDocumentBlock[]
): string | null {
  // As every page reads them, a blank line inside a block starting another.
  const shown = withParagraphs(blocks);
  const problems = sectionReadersOf(documentId).flatMap((entry) => {
    const inSection = shown.filter((block) => block.section === entry.section);
    const shownBy = `${entry.readers.join(', ')} ${entry.readers.length === 1 ? 'shows' : 'show'}`;
    if (inSection.length === 0) {
      return [
        `The section "${entry.section}" is gone, and ${shownBy} it. Start a section with exactly that name at the words it should show.`,
      ];
    }
    const missing: string[] = [];
    // The first one is the one shown.
    const heading = inSection.find((block) => block.type === 'heading');
    if (entry.needsHeading && !(heading && hasWords(heading.text))) {
      missing.push(
        `The section "${entry.section}" lost its heading, which ${shownBy}. Put a heading back in it.`
      );
    }
    const body = inSection.flatMap((block) =>
      block.type === 'list' ? block.items : block.type === 'paragraph' ? [block.text] : []
    );
    if (!body.some(hasWords)) {
      missing.push(
        `The section "${entry.section}" has no words${heading ? ' under its heading' : ''}, and ${shownBy} them. Write at least one paragraph or list in it.`
      );
    }
    return missing;
  });
  return problems.length === 0 ? null : `In "${documentId}": ${problems.join(' ')}`;
}

/** What reads the journey's text: every tier and module row. */
export const JOURNEY_READERS: readonly string[] = [
  'the journey map drawer and the module pages (/app/modules/…)',
  'the home page journey list (/)',
  'the resource drawer (module titles)',
  'the AI’s module context',
  'the public content API (/api/v1/app/content/journey-structure)',
];

/** What reads the discovery questions. */
export const QUESTION_READERS: readonly string[] = [
  'the public content API (/api/v1/app/content/discovery-questions)',
  'the discovery slots answers are filed under (one per question; a removed question keeps its answers)',
];

/** What reads the resource library. */
export const RESOURCE_READERS: readonly string[] = [
  'the resource drawer (/api/v1/app/content/resources)',
  'the list of resources the AI is given each turn',
  'the AI’s suggest_resource tool',
  'the chips on past suggestions in conversations',
];
