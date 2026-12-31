/**
 * The page editor's reads and writes (f-page-editor t-200): a draft per page,
 * shared by every admin, then publish, history and restore.
 *
 * ## A draft is the only thing typing changes
 *
 * A save writes `app_content_draft` and nothing a visitor reads. Publishing
 * copies the draft to `app_page`, records it as a revision and deletes the
 * draft, in one transaction. Restoring an old version writes the draft too, so
 * every change is reviewed before it goes out. A draft that says what is
 * already published is deleted, so "has a draft" always means "has changes".
 *
 * ## Two locks
 *
 * A save, discard, restore or publish names the draft it read by `id` and
 * `version` (null for "there was none"), so two admins cannot overwrite each
 * other. Both, because a page's next draft starts at version 1 again.
 *
 * A save and a publish also name the published `revisionRead`. A publish was
 * reviewed against it. A save that starts a draft holds every field as it was
 * then, so starting one from older words would undo what was published since.
 *
 * Drafts may overflow their place or hold an unfilled value: refusing a save
 * would lose words. Publishing refuses them (`wordProblems`).
 */

import { ConflictError, NotFoundError, ValidationError } from '@/lib/api/errors';
import { prisma } from '@/lib/db/client';
import { executeTransaction } from '@/lib/db/utils';
import {
  deleteDraft,
  draftMoved,
  nothingToRestore,
  PAGE_DRAFT,
  requireDraft,
  storedDraft,
  writeDraft,
  type Draft,
  type DraftItem,
  type DraftRef,
} from '@/lib/app/content/admin/drafts';
import { changedFieldsOf } from '@/lib/app/content/admin/keyed-import';
import {
  editorEmails,
  revisionMoved,
  revisionMovedNow,
  toChanges,
  toHistory,
  type RevisionEntry,
  type Tx,
} from '@/lib/app/content/admin/shared';
import {
  PAGE_DEFINITIONS,
  pageDefinition,
  type PageDefinition,
} from '@/lib/app/content/page-definitions';
import { parsePageWords } from '@/lib/app/content/page-store';
import {
  pageWordsSchema,
  tidyPageWords,
  wordProblems,
  type StoredWords,
} from '@/lib/app/content/page-words';

export interface PageSummary {
  id: string;
  /** When the published words last changed. */
  publishedAt: Date;
  draft: { updatedAt: Date; editorEmail: string | null } | null;
}

export type PageDraftRef = DraftRef;
export type PageDraft = Draft<StoredWords>;

export interface PageEditorView {
  id: string;
  /** The published revision, which a publish names as the one it was reviewed against. */
  revision: number;
  published: StoredWords;
  draft: PageDraft | null;
}

const draftOf = (page: PageDefinition): DraftItem => ({
  kind: PAGE_DRAFT,
  id: page.id,
  name: page.name,
});

export interface PageRevisionEntry extends RevisionEntry<StoredWords> {
  note: string | null;
}

function requirePage(id: string): PageDefinition {
  const page = pageDefinition(id);
  if (!page) throw new NotFoundError('There is no page with that id.');
  return page;
}

async function storedPage(client: Tx | typeof prisma, page: PageDefinition) {
  const row = await client.appPage.findFirst({ where: { slug: page.id } });
  if (!row) {
    throw new NotFoundError(`${page.name} has no words here. Run the seed or the migrations.`);
  }
  return { id: row.id, revision: row.revision, words: parsePageWords(row.slug, row.words) };
}

/**
 * Words written earlier, as this page's fields are now: a draft or an old
 * version keeps what it says, a field added since takes the published words,
 * and one the page no longer has is dropped.
 */
function onCurrentFields(
  page: PageDefinition,
  earlier: unknown,
  published: StoredWords
): StoredWords {
  const held: Record<string, unknown> =
    earlier !== null && typeof earlier === 'object' ? { ...earlier } : {};
  return Object.fromEntries(
    page.fields.map(({ key }) => {
      const words = held[key];
      return [key, typeof words === 'string' ? words : published[key]];
    })
  );
}

function changedKeys(page: PageDefinition, before: StoredWords, after: StoredWords): string[] {
  return changedFieldsOf(
    before,
    after,
    page.fields.map((field) => field.key)
  );
}

async function toView(page: PageDefinition): Promise<PageEditorView> {
  const [stored, draft] = await Promise.all([
    storedPage(prisma, page),
    storedDraft(prisma, draftOf(page)),
  ]);
  const emails = await editorEmails([draft?.editorId ?? null]);
  return {
    id: page.id,
    revision: stored.revision,
    published: stored.words,
    draft: draft && {
      id: draft.id,
      version: draft.version,
      words: onCurrentFields(page, draft.body, stored.words),
      updatedAt: draft.updatedAt,
      editorEmail: draft.editorId === null ? null : (emails.get(draft.editorId) ?? null),
      behind: draft.baseRevision !== stored.revision,
    },
  };
}

/** Every page the code has, in its order. One with no row is left out. */
export async function listPages(): Promise<PageSummary[]> {
  const [rows, drafts] = await Promise.all([
    prisma.appPage.findMany(),
    prisma.appContentDraft.findMany({ where: { kind: PAGE_DRAFT } }),
  ]);
  const emails = await editorEmails(drafts.map((draft) => draft.editorId));
  return PAGE_DEFINITIONS.flatMap(({ id }) => {
    const row = rows.find((candidate) => candidate.slug === id);
    if (!row) return [];
    const draft = drafts.find((candidate) => candidate.itemSlug === id);
    return [
      {
        id,
        publishedAt: row.updatedAt,
        draft: draft
          ? {
              updatedAt: draft.updatedAt,
              editorEmail: draft.editorId === null ? null : (emails.get(draft.editorId) ?? null),
            }
          : null,
      },
    ];
  });
}

export async function getPageForEditing(id: string): Promise<PageEditorView> {
  return toView(requirePage(id));
}

/** A page's draft words, or its published words when it has none. For an admin's preview. */
export async function getDraftWords(id: string): Promise<StoredWords> {
  const view = await getPageForEditing(id);
  return view.draft?.words ?? view.published;
}

function keepDraft(
  tx: Tx,
  page: PageDefinition,
  stored: { revision: number; words: StoredWords },
  words: StoredWords,
  read: PageDraftRef | null,
  editorId: string
): Promise<void> {
  return writeDraft(tx, draftOf(page), {
    body: words,
    unchanged: changedKeys(page, stored.words, words).length === 0,
    baseRevision: stored.revision,
    read,
    editorId,
  });
}

/** Keep these words as the page's draft. Nothing a visitor sees changes. */
export async function savePageDraft(
  id: string,
  words: StoredWords,
  read: { draft: PageDraftRef | null; revisionRead: number },
  editorId: string
): Promise<PageEditorView> {
  const page = requirePage(id);
  // Every field, or a tab left open across a deploy could blank a new one.
  if (!pageWordsSchema(page).safeParse(words).success) {
    throw new ValidationError(
      `The words of ${page.name} do not match its fields. Reload the page and make your change again.`
    );
  }
  await executeTransaction(async (tx) => {
    const stored = await storedPage(tx, page);
    if (read.draft === null && stored.revision !== read.revisionRead) {
      throw revisionMoved(page.name, stored.revision, read.revisionRead);
    }
    await keepDraft(tx, page, stored, tidyPageWords(page, words), read.draft, editorId);
  });
  return toView(page);
}

/** Throw the draft away. Returns the fields whose changes went, for the audit log. */
export async function discardPageDraft(
  id: string,
  read: PageDraftRef
): Promise<{ view: PageEditorView; changed: string[] }> {
  const page = requirePage(id);
  const { draft, published } = await toView(page);
  if (!draft) throw draftMoved(draftOf(page));
  await executeTransaction((tx) => deleteDraft(tx, draftOf(page), read));
  return { view: await toView(page), changed: changedKeys(page, published, draft.words) };
}

/**
 * Make the draft what everyone sees.
 *
 * @throws ConflictError when the draft or the published words moved since they
 *   were read, when nothing differs, or, naming each field, when words do not
 *   fit their place.
 */
export async function publishPageDraft(
  id: string,
  read: { draft: PageDraftRef; revisionRead: number; note: string | null },
  editorId: string
): Promise<{
  view: PageEditorView;
  changed: string[];
  changes: Record<string, { from: unknown; to: unknown }>;
}> {
  const page = requirePage(id);
  const outcome = await executeTransaction(async (tx) => {
    const stored = await storedPage(tx, page);
    if (stored.revision !== read.revisionRead) {
      throw revisionMoved(page.name, stored.revision, read.revisionRead);
    }
    const draft = await requireDraft(tx, draftOf(page), read.draft);
    const words = tidyPageWords(page, onCurrentFields(page, draft.body, stored.words));
    const problems = wordProblems(page, words);
    if (problems.length > 0) {
      throw new ConflictError(`${page.name} cannot be published yet. ${problems.join(' ')}`, {
        reason: 'words_do_not_fit',
        refusals: problems,
      });
    }
    const changed = changedKeys(page, stored.words, words);
    if (changed.length === 0) {
      throw new ConflictError(`${page.name} already says this. There is nothing to publish.`, {
        reason: 'nothing_to_publish',
      });
    }

    const revision = stored.revision + 1;
    const { count } = await tx.appPage.updateMany({
      where: { id: stored.id, revision: stored.revision },
      data: { words, revision },
    });
    if (count !== 1) {
      throw await revisionMovedNow(
        page.name,
        read.revisionRead,
        tx.appPage.findFirst({ where: { id: stored.id }, select: { revision: true } })
      );
    }
    await tx.appPageRevision.create({
      data: {
        pageSlug: page.id,
        pageId: stored.id,
        revision,
        words,
        changedFields: changed,
        origin: 'admin',
        note: read.note,
        editorId,
      },
    });
    await deleteDraft(tx, draftOf(page), read.draft);
    return { changed, changes: toChanges(stored.words, words, changed) };
  });
  return { view: await toView(page), ...outcome };
}

/** Every published version, newest first, each whole. */
export async function listPageHistory(id: string): Promise<PageRevisionEntry[]> {
  const page = requirePage(id);
  const [stored, rows] = await Promise.all([
    storedPage(prisma, page),
    prisma.appPageRevision.findMany({ where: { pageSlug: page.id } }),
  ]);
  const notes = new Map(rows.map((row) => [row.revision, row.note]));
  const entries = await toHistory(rows, (row) => onCurrentFields(page, row.words, stored.words));
  return entries.map((entry) => ({ ...entry, note: notes.get(entry.revision) ?? null }));
}

/**
 * Put an old version's words into the draft, to be reviewed and published.
 *
 * @throws ConflictError when they are the published words: writing those would
 *   delete the draft, and whatever anyone had in it.
 */
export async function restorePageVersion(
  id: string,
  revision: number,
  read: PageDraftRef | null,
  editorId: string
): Promise<{ view: PageEditorView; changed: string[] }> {
  const page = requirePage(id);
  const changed = await executeTransaction(async (tx) => {
    const stored = await storedPage(tx, page);
    const old = await tx.appPageRevision.findFirst({ where: { pageId: stored.id, revision } });
    if (!old) throw new NotFoundError(`${page.name} has no version ${revision}.`);
    const words = tidyPageWords(page, onCurrentFields(page, old.words, stored.words));
    const changed = changedKeys(page, stored.words, words);
    if (changed.length === 0) throw await nothingToRestore(tx, draftOf(page), read, revision);
    await keepDraft(tx, page, stored, words, read, editorId);
    return changed;
  });
  return { view: await toView(page), changed };
}
