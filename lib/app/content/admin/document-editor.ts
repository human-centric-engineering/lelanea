/**
 * The document editor's reads and writes (f-page-editor t-201): a draft per
 * foundational document, then publish, history and restore, as a page has
 * (`page-editor.ts`, whose rules on drafts and locks hold here too).
 *
 * Publishing is not a second way to write a document. It hands the draft to
 * `writeDocumentIn` (`documents.ts`), which keeps the rules every document
 * write has: sections a page selects, the version people agree to, and what is
 * worked out from the words.
 *
 * An old version is restored as words. Its version label is left behind, so
 * nobody who agreed to other words is counted as having agreed to these.
 */

import type { AppFoundationalDocument, Prisma } from '@prisma/client';

import { ConflictError, NotFoundError } from '@/lib/api/errors';
import { prisma } from '@/lib/db/client';
import { executeTransaction } from '@/lib/db/utils';
import {
  changedDocumentParts,
  documentProblems,
  documentWordsSchema,
  publishedDocumentWords,
  tidyDocumentWords,
  type DocumentWords,
} from '@/lib/app/content/admin/document-draft';
import {
  documentFieldsOf,
  documentSnapshotOf,
  nextDocumentVersion,
  writeDocumentIn,
  type FieldChanges,
} from '@/lib/app/content/admin/documents';
import {
  deleteDraft,
  DOCUMENT_DRAFT,
  draftMoved,
  nothingToRestore,
  requireDraft,
  storedDraft,
  writeDraft,
  type Draft,
  type DraftItem,
  type DraftRef,
} from '@/lib/app/content/admin/drafts';
import {
  documentPlaces,
  sectionReadersOf,
  type DocumentPlace,
  type SectionReader,
} from '@/lib/app/content/admin/readers';
import {
  editorEmails,
  revisionMoved,
  toHistory,
  type RevisionEntry,
  type Tx,
} from '@/lib/app/content/admin/shared';
import { syncKnowledgeMirror } from '@/lib/app/content/document-store';

export type DocumentDraft = Draft<DocumentWords>;

export interface DocumentEditorView {
  id: string;
  /** The published revision, which a publish names as the one it was reviewed against. */
  revision: number;
  published: DocumentWords;
  draft: DocumentDraft | null;
  /** The published version label, which people agree to where that applies. */
  version: string;
  /** People agree to it before Lelanea opens, so changed words ask them again. */
  requiresAcknowledgement: boolean;
  /** The version the next changed words get, or null when nobody agrees to it. */
  nextVersion: string | null;
  /** Everywhere it is shown. */
  shownIn: DocumentPlace[];
  /** The sections a page selects by name, which the editor locks. */
  lockedSections: readonly SectionReader[];
}

export interface DocumentVersionEntry extends RevisionEntry<DocumentWords> {
  /** Its version label at the time. */
  version: string;
}

async function storedDocument(
  client: Tx | typeof prisma,
  id: string
): Promise<AppFoundationalDocument> {
  const row = await client.appFoundationalDocument.findFirst({ where: { slug: id } });
  if (!row) throw new NotFoundError('There is no document with that id.');
  return row;
}

const draftOf = (row: AppFoundationalDocument): DraftItem => ({
  kind: DOCUMENT_DRAFT,
  id: row.slug,
  name: `"${row.title}"`,
});

const wordsOf = (row: AppFoundationalDocument) => publishedDocumentWords(documentFieldsOf(row));

/** A kept draft, each part read on its own: one this code cannot read is as published. */
function draftWords(body: unknown, published: DocumentWords): DocumentWords {
  const held: Record<string, unknown> =
    body !== null && typeof body === 'object' ? { ...body } : {};
  const parts = Object.entries(documentWordsSchema.shape).flatMap(([key, schema]) => {
    const parsed = schema.safeParse(held[key]);
    return parsed.success ? [[key, parsed.data] as const] : [];
  });
  return documentWordsSchema.parse({ ...published, ...Object.fromEntries(parts) });
}

/** What a new reading order, or a new language for the collection, changes in a document. */
const NOT_WORDS: readonly string[] = ['position', 'locale'];

/**
 * Whether a document has changed since `revision` in anything a draft holds.
 * Moving it up the list counts as a revision too, and must not warn or refuse
 * somebody who is writing. A gap in the history is taken as a change.
 */
async function changedSince(
  client: Tx | typeof prisma,
  row: AppFoundationalDocument,
  revision: number
): Promise<boolean> {
  if (row.revision === revision) return false;
  const since = await client.appFoundationalDocumentRevision.findMany({
    where: { documentId: row.id, revision: { gt: revision } },
    select: { changedFields: true },
  });
  return (
    since.length !== row.revision - revision ||
    since.some((past) => past.changedFields.some((field) => !NOT_WORDS.includes(field)))
  );
}

async function toView(id: string): Promise<DocumentEditorView> {
  const row = await storedDocument(prisma, id);
  const [draft, nextVersion] = await Promise.all([
    storedDraft(prisma, draftOf(row)),
    row.requiresAcknowledgement ? nextDocumentVersion(prisma, row) : null,
  ]);
  const [emails, behind] = await Promise.all([
    editorEmails([draft?.editorId ?? null]),
    draft !== null && changedSince(prisma, row, draft.baseRevision),
  ]);
  const published = wordsOf(row);
  return {
    id: row.slug,
    revision: row.revision,
    published,
    draft: draft && {
      id: draft.id,
      version: draft.version,
      words: draftWords(draft.body, published),
      updatedAt: draft.updatedAt,
      editorEmail: draft.editorId === null ? null : (emails.get(draft.editorId) ?? null),
      behind,
    },
    version: row.version,
    requiresAcknowledgement: row.requiresAcknowledgement,
    nextVersion,
    shownIn: documentPlaces(row.slug),
    lockedSections: sectionReadersOf(row.slug),
  };
}

export function getDocumentForEditing(id: string): Promise<DocumentEditorView> {
  return toView(id);
}

/** Keep these words as the draft. Returns the parts that differ from what is published. */
async function keepDraft(
  tx: Tx,
  row: AppFoundationalDocument,
  typed: DocumentWords,
  read: DraftRef | null,
  editorId: string
): Promise<string[]> {
  const published = wordsOf(row);
  const words = tidyDocumentWords(typed, { published, version: row.version });
  const changed = changedDocumentParts(published, words);
  const body: Prisma.InputJsonObject = {
    ...words,
    blocks: words.blocks.map((block) => ({ ...block })),
  };
  await writeDraft(tx, draftOf(row), {
    body,
    unchanged: changed.length === 0,
    baseRevision: row.revision,
    read,
    editorId,
  });
  return changed;
}

/** Keep these words as the document's draft. Nothing anyone reads changes. */
export async function saveDocumentDraft(
  id: string,
  words: DocumentWords,
  read: { draft: DraftRef | null; revisionRead: number },
  editorId: string
): Promise<DocumentEditorView> {
  await executeTransaction(async (tx) => {
    const row = await storedDocument(tx, id);
    if (read.draft === null && (await changedSince(tx, row, read.revisionRead))) {
      throw revisionMoved(`"${row.title}"`, row.revision, read.revisionRead);
    }
    await keepDraft(tx, row, words, read.draft, editorId);
  });
  return toView(id);
}

/** Throw the draft away. Returns the parts whose changes went, for the audit log. */
export async function discardDocumentDraft(
  id: string,
  read: DraftRef
): Promise<{ view: DocumentEditorView; changed: string[] }> {
  const { draft, published } = await toView(id);
  await executeTransaction(async (tx) => {
    const item = draftOf(await storedDocument(tx, id));
    if (!draft) throw draftMoved(item);
    await deleteDraft(tx, item, read);
  });
  return {
    view: await toView(id),
    changed: draft ? changedDocumentParts(published, draft.words) : [],
  };
}

/**
 * Make the draft what everyone reads.
 *
 * @throws ConflictError when the draft or the published words moved since they
 *   were read, when nothing differs, when the words cannot be shown, or when
 *   people would be asked to agree again and `askAgain` does not confirm it.
 */
export async function publishDocumentDraft(
  id: string,
  read: { draft: DraftRef; revisionRead: number; askAgain: boolean },
  editorId: string
): Promise<{
  view: DocumentEditorView;
  changed: string[];
  changes: FieldChanges;
  mintedVersion: string | null;
}> {
  const { changed, changes, mintedVersion } = await executeTransaction(async (tx) => {
    const row = await storedDocument(tx, id);
    if (await changedSince(tx, row, read.revisionRead)) {
      throw revisionMoved(`"${row.title}"`, row.revision, read.revisionRead);
    }
    const draft = await requireDraft(tx, draftOf(row), read.draft);
    const published = wordsOf(row);
    const words = tidyDocumentWords(draftWords(draft.body, published), {
      published,
      version: row.version,
    });
    const problems = documentProblems(id, words);
    if (problems.length > 0) {
      throw new ConflictError(`"${row.title}" cannot be published yet. ${problems.join(' ')}`, {
        reason: 'words_do_not_fit',
        refusals: problems,
      });
    }
    const outcome = await writeDocumentIn(
      tx,
      id,
      (before) => ({
        ...before,
        title: words.title,
        subtitle: words.subtitle || null,
        category: words.category,
        surface: words.surface,
        renderStyle: words.renderStyle || null,
        renderNote: words.renderNote || null,
        version: words.version || before.version,
        blocks: words.blocks,
      }),
      { revisionRead: row.revision, askAgain: read.askAgain, editorId }
    );
    if (outcome.changed.length === 0) {
      throw new ConflictError(`"${row.title}" already says this. There is nothing to publish.`, {
        reason: 'nothing_to_publish',
      });
    }
    await deleteDraft(tx, draftOf(row), read.draft);
    return outcome;
  });
  await syncKnowledgeMirror();
  return { view: await toView(id), changed, changes, mintedVersion };
}

/** Every published version, newest first, each whole. */
export async function listDocumentVersions(id: string): Promise<DocumentVersionEntry[]> {
  const row = await storedDocument(prisma, id);
  const rows = await prisma.appFoundationalDocumentRevision.findMany({
    where: { documentId: row.id },
  });
  const labels = new Map(rows.map((past) => [past.revision, past.version]));
  const entries = await toHistory(rows, (past) => publishedDocumentWords(documentSnapshotOf(past)));
  return entries.map((entry) => ({ ...entry, version: labels.get(entry.revision) ?? '' }));
}

/**
 * Put an old version's words into the draft, to be reviewed and published.
 *
 * @throws ConflictError when they are the published words: writing those would
 *   delete the draft, and whatever anyone had in it.
 */
export async function restoreDocumentVersion(
  id: string,
  revision: number,
  read: DraftRef | null,
  editorId: string
): Promise<{ view: DocumentEditorView; changed: string[] }> {
  const changed = await executeTransaction(async (tx) => {
    const row = await storedDocument(tx, id);
    const past = await tx.appFoundationalDocumentRevision.findFirst({
      where: { documentId: row.id, revision },
    });
    if (!past) throw new NotFoundError(`"${row.title}" has no version ${revision}.`);
    const words = publishedDocumentWords(documentSnapshotOf(past));
    const published = wordsOf(row);
    const kept = tidyDocumentWords(words, { published, version: row.version });
    if (changedDocumentParts(published, kept).length === 0) {
      throw await nothingToRestore(tx, draftOf(row), read, revision);
    }
    return keepDraft(tx, row, words, read, editorId);
  });
  return { view: await toView(id), changed };
}
