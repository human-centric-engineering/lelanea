/**
 * Her foundational documents, edited in the admin (f-content-seeds t-91).
 *
 * The other writer to `app_foundational_document` besides the seed. Every write
 * here ends in `syncKnowledgeMirror()` (`lib/app/content/document-store.ts`), so
 * an edit reaches the agent's knowledge base as well as every page and client.
 * The pages and the public API read the rows per request with no cache, and the
 * API's ETag is computed over the record including `revision`, so an edit is
 * what the next request of every client sees.
 *
 * ## Three rules the editor enforces rather than leaves to care
 *
 * - **A document is never deleted while something reads it.** Every one of the
 *   seven is rendered by id somewhere (`DOCUMENT_READERS`), and a surface that
 *   cannot find its document throws at render. So delete is refused with the
 *   readers named, and the editor says so beside the button rather than failing
 *   on save.
 * - **A section key code selects by cannot be removed or renamed here.** A
 *   surface asks for it by a name written in code (`SECTION_READERS`), and a
 *   missing key throws `MissingSectionError` at render. Renaming one is a code
 *   change to the named reader in the same PR, so the editor refuses it and
 *   names the reader. Every other key is free to add, rename or remove.
 * - **Changing the words of a document people must agree to asks them to agree
 *   again.** The gate requires an acknowledgement of exactly the document's
 *   `version` (`lib/app/gateway/acknowledgements.ts`). A save that changes the
 *   title, subtitle or blocks of a document with `requiresAcknowledgement`, and
 *   leaves the version alone, mints the next one (`1.1` → `1.2`), and every
 *   member is gated again. An admin who types a version of their own gets that
 *   one instead. Either way the write must carry `askAgain`, which the review
 *   screen sends once its box is ticked (t-201), or it is refused.
 *   `requiresAcknowledgement` itself is not editable: which documents gate is
 *   `DOCUMENT_FOR_KIND`, in code.
 *
 * ## What every write works out from the words (t-201)
 *
 * `placeholders` is found in the blocks, never taken from a caller; a blank line
 * inside a block starts a new one; and `[First Name]` becomes the merge field
 * that is filled in (`document-words.ts`).
 *
 * The admin edits a draft (`document-editor.ts`), whose publish is
 * {@link writeDocumentIn}. `updateDocument` and `restoreDocumentRevision` are
 * the same write without a draft, for the content API.
 *
 * ## The import mints nothing
 *
 * A file that changes an acknowledged document's words must carry a new version
 * for it, or the import is refused. Minting on import would not be idempotent: a
 * second apply of the same file would find the text equal, the stored version
 * newer than the file's, and plan the version back.
 *
 * @see lib/app/content/admin/shared.ts — the lock, and why it is on `revision`
 * @see lib/app/content/content-files.ts — the file shape the export writes
 */

import type { AppFoundationalDocument, AppFoundationalDocumentRevision } from '@prisma/client';

import { z } from 'zod';

import { ConflictError, NotFoundError, ValidationError } from '@/lib/api/errors';
import { prisma } from '@/lib/db/client';
import { executeTransaction } from '@/lib/db/utils';
import {
  foundationalDocumentsFileSchema,
  storedDocumentBlocksSchema,
  type FoundationalDocumentsFile,
} from '@/lib/app/content/schemas';
import {
  toStoredDocument,
  type ContentCollectionMeta,
  type DocumentSeed,
  type FoundationalDocumentDetail,
} from '@/lib/app/content/document-view';
import { DOCUMENT_SNAPSHOT_FIELDS, syncKnowledgeMirror } from '@/lib/app/content/document-store';
import { idsBySlug } from '@/lib/app/content/row-ids';
import {
  foundationalFileFromRows,
  foundationalSeedFromFile,
} from '@/lib/app/content/content-files';
import {
  changedFieldsOf,
  planKeyedImport,
  stableJson,
  type KeyedPlan,
} from '@/lib/app/content/admin/keyed-import';
import {
  brokenSections,
  DOCUMENT_READERS,
  sectionReadersOf,
  type SectionReader,
} from '@/lib/app/content/admin/readers';
import {
  type ContentImportPlan,
  type ImportPlanSection,
  editorEmails,
  guardedRemoval,
  IMPORT_TX_TIMEOUT_MS,
  importRefused,
  nextAcknowledgementVersion,
  parkingPosition,
  parseContentFile,
  type RevisionEntry,
  revisionMoved,
  revisionMovedNow,
  sectionsWriteNothing,
  staleRow,
  toChanges,
  toHistory,
  toPlanSection,
  type Tx,
} from '@/lib/app/content/admin/shared';
import { DOCUMENT_DRAFT } from '@/lib/app/content/admin/drafts';
import type { DocumentEdit, DocumentCollectionEdit } from '@/lib/app/content/admin/validation';
import { documentPlaceholders, tidyBlocks } from '@/lib/app/content/document-words';

const categorySchema = z.enum(['onboarding', 'about', 'legal']);

// ─── Shapes ─────────────────────────────────────────────────────────────────

/** Every field a revision snapshots: the seed's write, whole. */
export type DocumentFields = Omit<DocumentSeed, 'id'>;
type DocumentField = (typeof DOCUMENT_SNAPSHOT_FIELDS)[number];

/** One document as the editor reads it. */
export interface DocumentAdminRow extends FoundationalDocumentDetail {
  position: number;
  /** Who renders it by id. Non-empty means it cannot be deleted. */
  readers: readonly string[];
  /** The section keys code selects by in this document, which the editor locks. */
  lockedSections: readonly SectionReader[];
}

/** Someone is part way through changing this document. */
export interface DocumentDraftSummary {
  updatedAt: Date;
  editorEmail: string | null;
}

export interface DocumentsAdminView {
  /** False before the seed has run. */
  seeded: boolean;
  collection: (ContentCollectionMeta & { updatedAt: string }) | null;
  documents: (DocumentAdminRow & { draft: DocumentDraftSummary | null })[];
}

/** What one write changed, as the audit log records it. */
export type FieldChanges = Record<string, { from: unknown; to: unknown }>;

export interface DocumentWriteResult {
  document: DocumentAdminRow;
  changed: DocumentField[];
  changes: FieldChanges;
  /** The new acknowledgement version this save minted, or null. */
  mintedVersion: string | null;
}

// ─── Row helpers ────────────────────────────────────────────────────────────

export function documentFieldsOf(row: AppFoundationalDocument): DocumentFields {
  const detail = toStoredDocument(row);
  return {
    position: row.position,
    title: detail.title,
    subtitle: detail.subtitle,
    category: detail.category,
    surface: detail.surface,
    requiresAcknowledgement: detail.requiresAcknowledgement,
    placeholders: [...detail.placeholders],
    renderStyle: detail.renderStyle,
    renderNote: detail.renderNote,
    blocks: detail.blocks.map((block) => ({ ...block })),
    version: detail.version,
    locale: detail.locale,
  };
}

function toAdminRow(row: AppFoundationalDocument): DocumentAdminRow {
  return {
    ...toStoredDocument(row),
    position: row.position,
    readers: DOCUMENT_READERS[row.slug] ?? [],
    lockedSections: sectionReadersOf(row.slug),
  };
}

function diff(before: DocumentFields, after: DocumentFields): DocumentField[] {
  return changedFieldsOf(before, after, DOCUMENT_SNAPSHOT_FIELDS);
}

/** The fields a change to which asks people to agree again. */
const AGREED_TEXT_FIELDS: readonly DocumentField[] = ['title', 'subtitle', 'blocks'];

function textChanged(before: DocumentFields, after: DocumentFields): boolean {
  return diff(before, after).some((field) => AGREED_TEXT_FIELDS.includes(field));
}

/** The caller's next state, with everything worked out from its words. */
function settled(before: DocumentFields, next: DocumentFields): DocumentFields {
  // Words nobody changed stay exactly as stored, blank lines included.
  const tidied = tidyBlocks(next.blocks);
  const blocks =
    stableJson(tidied) === stableJson(tidyBlocks(before.blocks)) ? before.blocks : tidied;
  return { ...next, blocks, placeholders: documentPlaceholders(blocks) };
}

function notFound(id: string): NotFoundError {
  return new NotFoundError(`There is no foundational document "${id}".`);
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export async function getDocumentsAdminView(): Promise<DocumentsAdminView> {
  const [collection, rows, drafts] = await Promise.all([
    prisma.appDocumentCollection.findFirst({ orderBy: { createdAt: 'asc' } }),
    prisma.appFoundationalDocument.findMany({ orderBy: { position: 'asc' } }),
    prisma.appContentDraft.findMany({ where: { kind: DOCUMENT_DRAFT } }),
  ]);
  const emails = await editorEmails(drafts.map((draft) => draft.editorId));
  return {
    seeded: collection !== null,
    collection: collection && {
      id: collection.slug,
      title: collection.title,
      version: collection.version,
      locale: collection.locale,
      updatedAt: collection.updatedAt.toISOString(),
    },
    documents: rows.map((row) => {
      const draft = drafts.find((candidate) => candidate.itemSlug === row.slug);
      return {
        ...toAdminRow(row),
        draft: draft
          ? {
              updatedAt: draft.updatedAt,
              editorEmail: draft.editorId === null ? null : (emails.get(draft.editorId) ?? null),
            }
          : null,
      };
    }),
  };
}

export function documentSnapshotOf(row: AppFoundationalDocumentRevision): DocumentFields {
  return {
    position: row.position,
    title: row.title,
    subtitle: row.subtitle,
    category: categorySchema.parse(row.category),
    surface: row.surface,
    requiresAcknowledgement: row.requiresAcknowledgement,
    placeholders: row.placeholders,
    renderStyle: row.renderStyle,
    renderNote: row.renderNote,
    blocks: storedDocumentBlocksSchema.parse(row.blocks),
    version: row.version,
    locale: row.locale,
  };
}

/** Every revision of one document, newest first. */
export async function listDocumentHistory(id: string): Promise<RevisionEntry<DocumentFields>[]> {
  const document = await prisma.appFoundationalDocument.findFirst({
    where: { slug: id },
    select: { id: true },
  });
  if (!document) throw notFound(id);
  const revisions = await prisma.appFoundationalDocumentRevision.findMany({
    where: { documentId: document.id },
    orderBy: { revision: 'desc' },
  });
  return toHistory(revisions, documentSnapshotOf);
}

// ─── Writes ─────────────────────────────────────────────────────────────────

/** Every version label a document has had. */
async function versionsUsed(client: Tx | typeof prisma, documentId: string): Promise<Set<string>> {
  const past = await client.appFoundationalDocumentRevision.findMany({
    where: { documentId },
    select: { version: true },
  });
  return new Set(past.map((row) => row.version));
}

/**
 * The version changed words get in a document people agree to: the next label
 * it has never had, since whoever agreed to an old one would not be asked again.
 */
export async function nextDocumentVersion(
  client: Tx | typeof prisma,
  row: Pick<AppFoundationalDocument, 'id' | 'version'>
): Promise<string> {
  const used = await versionsUsed(client, row.id);
  let next = nextAcknowledgementVersion(row.version);
  while (used.has(next)) next = nextAcknowledgementVersion(next);
  return next;
}

interface DocumentWrite {
  revisionRead: number;
  /** The admin has confirmed that everyone will be asked to agree again. */
  askAgain: boolean;
  editorId: string;
}

/**
 * Write one document's next state, if it differs, as a row update plus a
 * revision, only while the revision is the one that was read. Every
 * single-document write goes through here, publishing a draft included, inside
 * the caller's transaction. The caller owes `syncKnowledgeMirror()` once that
 * has committed and something changed.
 */
export async function writeDocumentIn(
  tx: Tx,
  id: string,
  toNext: (before: DocumentFields) => DocumentFields,
  { revisionRead, askAgain, editorId }: DocumentWrite
): Promise<DocumentWriteResult> {
  const row = await tx.appFoundationalDocument.findFirst({ where: { slug: id } });
  if (!row) throw notFound(id);
  if (row.revision !== revisionRead)
    throw revisionMoved(`"${row.title}"`, row.revision, revisionRead);

  const before = documentFieldsOf(row);
  let next = settled(before, toNext(before));

  const broken = brokenSections(id, next.blocks);
  if (broken) throw new ConflictError(broken, { reason: 'section_in_use' });

  let mintedVersion: string | null = null;
  if (before.requiresAcknowledgement) {
    const typed = next.version !== before.version;
    if (typed || textChanged(before, next)) {
      if (!askAgain) throw agreementNotConfirmed(before.title);
      if (!typed) {
        mintedVersion = await nextDocumentVersion(tx, row);
        next = { ...next, version: mintedVersion };
      } else if ((await versionsUsed(tx, row.id)).has(next.version)) {
        throw versionUsed(before.title, next.version);
      }
    }
  }

  const changed = diff(before, next);
  if (changed.length === 0) {
    return { document: toAdminRow(row), changed, changes: {}, mintedVersion: null };
  }

  const revision = row.revision + 1;
  const { count } = await tx.appFoundationalDocument.updateMany({
    where: { id: row.id, revision: revisionRead },
    data: { ...next, revision },
  });
  if (count === 0)
    throw await revisionMovedNow(
      `"${row.title}"`,
      revisionRead,
      tx.appFoundationalDocument.findFirst({ where: { id: row.id }, select: { revision: true } })
    );
  await tx.appFoundationalDocumentRevision.create({
    data: {
      documentSlug: id,
      documentId: row.id,
      revision,
      ...next,
      changedFields: changed,
      origin: 'admin',
      editorId,
    },
  });
  const saved = await tx.appFoundationalDocument.findFirstOrThrow({ where: { id: row.id } });
  return {
    document: toAdminRow(saved),
    changed,
    changes: toChanges(before, next, changed),
    mintedVersion,
  };
}

async function writeDocument(
  id: string,
  toNext: (before: DocumentFields) => DocumentFields,
  write: DocumentWrite
): Promise<DocumentWriteResult> {
  const result = await executeTransaction((tx) => writeDocumentIn(tx, id, toNext, write));
  if (result.changed.length > 0) await syncKnowledgeMirror();
  return result;
}

function agreementNotConfirmed(title: string): ConflictError {
  return new ConflictError(
    `Everyone will be asked to agree to "${title}" again. Tick the box to confirm that, then publish.`,
    { reason: 'agreement_not_confirmed' }
  );
}

/** People who agreed to this label before would count as having agreed to these words. */
function versionUsed(title: string, version: string): ConflictError {
  return new ConflictError(
    `"${title}" has already had a version ${version}, so people who agreed to that would not be asked again. Type a label it has not used, or leave the version empty.`,
    { reason: 'version_used' }
  );
}

/**
 * Save an edit to one document.
 *
 * `blocks` is validated with the stored-blocks schema (contiguous sections,
 * the block shapes), and the keys code selects by must survive. See the file
 * header for the acknowledgement rule.
 */
export function updateDocument(
  id: string,
  edit: DocumentEdit,
  write: DocumentWrite
): Promise<DocumentWriteResult> {
  const blocks = storedDocumentBlocksSchema.safeParse(edit.blocks);
  if (!blocks.success) {
    throw new ValidationError('Those blocks are not a valid document', {
      errors: blocks.error.issues.map((issue) => ({
        path: ['blocks', ...issue.path].join('.'),
        message: issue.message,
      })),
    });
  }
  return writeDocument(id, (before) => ({ ...before, ...edit, blocks: blocks.data }), write);
}

/**
 * Put one document back to how it stood at an earlier revision, as a new
 * revision. Never a rewind: the history keeps every step, including this one.
 *
 * Its reading position stays where it is now, because moving one document
 * would collide with whichever holds that place today; reordering is its own
 * act. For a document people agree to, the version is not put back either: the
 * words change, so the acknowledgement rule mints the next one, and nobody who
 * agreed to the later words is counted as having agreed to these.
 */
export async function restoreDocumentRevision(
  id: string,
  revision: number,
  write: DocumentWrite
): Promise<DocumentWriteResult> {
  const document = await prisma.appFoundationalDocument.findFirst({
    where: { slug: id },
    select: { id: true },
  });
  const past = document
    ? await prisma.appFoundationalDocumentRevision.findUnique({
        where: { documentId_revision: { documentId: document.id, revision } },
      })
    : null;
  if (!past) throw new NotFoundError(`"${id}" has no revision ${revision}.`);
  const snapshot = documentSnapshotOf(past);

  return writeDocument(
    id,
    (before) => ({
      ...snapshot,
      position: before.position,
      requiresAcknowledgement: before.requiresAcknowledgement,
      version: before.requiresAcknowledgement ? before.version : snapshot.version,
      locale: before.locale,
    }),
    write
  );
}

/**
 * Delete one document, at the revision read. Refused for every document a
 * surface renders, which today is all seven, for one a resource opens in the
 * app, and for one a key's words cite as their source (`sourceId` holds no
 * foreign key, so nothing else would stop it — and words citing a missing
 * document leave the library unable to export, import or save them).
 */
export async function deleteDocument(
  id: string,
  revisionRead: number,
  editorId: string
): Promise<void> {
  const readers = DOCUMENT_READERS[id] ?? [];
  if (readers.length > 0) {
    throw guardedRemoval(
      `"${id}"`,
      readers,
      'A document a surface renders can be edited, never deleted.'
    );
  }

  await executeTransaction(async (tx) => {
    const row = await tx.appFoundationalDocument.findFirst({ where: { slug: id } });
    if (!row) throw notFound(id);
    if (row.revision !== revisionRead)
      throw revisionMoved(`"${row.title}"`, row.revision, revisionRead);
    const opening = await tx.appResource.findMany({
      where: { documentId: row.id },
      select: { slug: true },
    });
    if (opening.length > 0) {
      throw guardedRemoval(
        `"${id}"`,
        opening.map((resource) => `the resource "${resource.slug}"`),
        'Point those articles elsewhere first.'
      );
    }
    const citing = await tx.appResourceWords.findMany({
      where: { sourceCollection: WORDS_DOCUMENT_SOURCE, sourceId: id },
      select: { key: true },
    });
    if (citing.length > 0) {
      throw guardedRemoval(
        `"${id}"`,
        citing.map((words) => `the words for "${words.key}"`),
        'Cite another document in those words first.'
      );
    }
    await tx.appFoundationalDocument.delete({ where: { id: row.id } });
    await tx.appContentDraft.deleteMany({ where: { kind: DOCUMENT_DRAFT, itemSlug: id } });
    // Keep reading positions contiguous: an export numbers from its list.
    const rest = await tx.appFoundationalDocument.findMany({ orderBy: { position: 'asc' } });
    await applyPositions(tx, rest, new Map(rest.map((doc, index) => [doc.slug, index])), editorId);
  });
  await syncKnowledgeMirror();
}

/**
 * Move documents to new reading positions, parking first so no two share a
 * place mid-move, and record each move as a revision.
 */
async function applyPositions(
  tx: Tx,
  rows: readonly AppFoundationalDocument[],
  positions: ReadonlyMap<string, number>,
  editorId: string
): Promise<number> {
  const moving = rows.filter((row) => positions.get(row.slug) !== row.position);
  for (const [index, row] of moving.entries()) {
    await tx.appFoundationalDocument.update({
      where: { id: row.id },
      data: { position: parkingPosition(index) },
    });
  }
  for (const row of moving) {
    const position = positions.get(row.slug)!;
    const revision = row.revision + 1;
    await tx.appFoundationalDocument.update({
      where: { id: row.id },
      data: { position, revision },
    });
    await tx.appFoundationalDocumentRevision.create({
      data: {
        documentSlug: row.slug,
        documentId: row.id,
        revision,
        ...documentFieldsOf(row),
        position,
        changedFields: ['position'],
        origin: 'admin',
        editorId,
      },
    });
  }
  return moving.length;
}

/**
 * Put the documents in a new reading order. `order` names every document once,
 * each with the revision the admin read, so a reorder against a list someone
 * else has since changed is refused rather than applied to the wrong rows.
 */
export async function reorderDocuments(
  order: readonly { id: string; revision: number }[],
  editorId: string
): Promise<{ moved: number }> {
  return executeTransaction(async (tx) => {
    const rows = await tx.appFoundationalDocument.findMany({ orderBy: { position: 'asc' } });
    const byId = new Map(rows.map((row) => [row.slug, row]));
    if (
      order.length !== rows.length ||
      new Set(order.map((entry) => entry.id)).size !== rows.length
    ) {
      throw new ValidationError('A new order must name every document exactly once.');
    }
    for (const entry of order) {
      const row = byId.get(entry.id);
      if (!row) throw notFound(entry.id);
      if (row.revision !== entry.revision)
        throw revisionMoved(`"${row.title}"`, row.revision, entry.revision);
    }
    const moved = await applyPositions(
      tx,
      rows,
      new Map(order.map((entry, index) => [entry.id, index])),
      editorId
    );
    return { moved };
  });
}

/**
 * Save the collection's own fields: its title, its version label and its
 * locale. A new locale is written to every document too, because a document's
 * locale is always the collection's (the file has one).
 */
export async function updateDocumentCollection(
  edit: DocumentCollectionEdit,
  updatedAtRead: string,
  editorId: string
): Promise<{ changed: string[]; changes: FieldChanges }> {
  const result = await executeTransaction(async (tx) => {
    const collection = await tx.appDocumentCollection.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!collection) throw new NotFoundError('The documents have not been seeded yet.');
    if (collection.updatedAt.toISOString() !== updatedAtRead) throw staleRow('The collection');

    const before = {
      title: collection.title,
      version: collection.version,
      locale: collection.locale,
    };
    const changed = changedFieldsOf(before, edit, ['title', 'version', 'locale']);
    if (changed.length === 0) return { changed, changes: {} };

    const { count } = await tx.appDocumentCollection.updateMany({
      where: { id: collection.id, updatedAt: collection.updatedAt },
      data: edit,
    });
    if (count === 0) throw staleRow('The collection');

    if (changed.includes('locale')) {
      const documents = await tx.appFoundationalDocument.findMany({ orderBy: { position: 'asc' } });
      for (const row of documents.filter((doc) => doc.locale !== edit.locale)) {
        const revision = row.revision + 1;
        await tx.appFoundationalDocument.update({
          where: { id: row.id },
          data: { locale: edit.locale, revision },
        });
        await tx.appFoundationalDocumentRevision.create({
          data: {
            documentSlug: row.slug,
            documentId: row.id,
            revision,
            ...documentFieldsOf(row),
            locale: edit.locale,
            changedFields: ['locale'],
            origin: 'admin',
            editorId,
          },
        });
      }
    }
    return {
      changed,
      changes: Object.fromEntries(
        changed.map((field) => [field, { from: before[field], to: edit[field] }])
      ),
    };
  });
  if (result.changed.includes('locale')) await syncKnowledgeMirror();
  return result;
}

// ─── Export ─────────────────────────────────────────────────────────────────

/** `lelanea-foundational-documents-2026-09-23.json` */
export function documentsExportFilename(now: Date): string {
  return `lelanea-foundational-documents-${now.toISOString().slice(0, 10)}.json`;
}

/**
 * The stored documents as a documents file, in the shape the seed reads.
 *
 * Parsed with the seed's own schema before it is returned, so an export that
 * could not be imported, or seeded, is a throw here rather than a file that
 * fails at the other end.
 */
export async function exportDocumentsFile(): Promise<FoundationalDocumentsFile> {
  const { collection, documents } = await getDocumentsAdminView();
  if (!collection) {
    throw new ConflictError('There is nothing to export: the documents have not been seeded.', {
      reason: 'nothing_to_export',
    });
  }
  const file = foundationalFileFromRows(collection, documents);
  const parsed = foundationalDocumentsFileSchema.safeParse(file);
  if (!parsed.success) {
    throw new ConflictError(
      `The stored documents cannot be written as a file: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.')} — ${issue.message}`)
        .join('; ')}.`,
      { reason: 'unexportable' }
    );
  }
  return parsed.data;
}

// ─── Import ─────────────────────────────────────────────────────────────────

/** The `sourceCollection` of words that cite one of these documents. */
const WORDS_DOCUMENT_SOURCE = 'foundational_documents';

/** A guarded removal's other way out: only a removal import removes (t-100). */
const KEEP_INSTEAD = ' Or import without removing what the file leaves out, and it is kept.';

interface StoredDocuments {
  /** `id` is the collection's authored name; `rowId` its generated id (t-113). */
  collection: {
    id: string;
    rowId: string;
    title: string;
    version: string;
    locale: string;
  } | null;
  rows: readonly AppFoundationalDocument[];
  /** Every resource that opens a document, retired ones included: each holds its document. */
  openedBy: readonly { id: string; documentId: string }[];
  /** Every key whose words cite a foundational document as their source. */
  citedBy: readonly { key: string; documentId: string }[];
}

interface DocumentsImport {
  plan: ContentImportPlan;
  documents: KeyedPlan<DocumentFields>;
  collection: { id: string; title: string; version: string; locale: string } | null;
  collectionChanged: string[];
}

/**
 * What a documents file would do to these rows. Pure: the preview returns it,
 * and apply computes it again inside its transaction.
 *
 * A stored document the file leaves out is kept, after the file's own in its
 * stored order (t-100). With `removeAbsent` it is deleted instead, which is
 * refused for any document something reads. Section keys and acknowledgement
 * versions are checked as the editor checks them; see the file header.
 */
export function planDocumentsImport(
  file: FoundationalDocumentsFile,
  stored: StoredDocuments,
  removeAbsent: boolean
): DocumentsImport {
  const seed = foundationalSeedFromFile(file);
  const refusals: string[] = [];

  if (!stored.collection) {
    refusals.push(
      'The documents have not been seeded, so there is nothing to import into. Run the seed first.'
    );
  } else if (stored.collection.id !== seed.collection.id) {
    refusals.push(
      `This file is for the collection "${seed.collection.id}", and this database holds "${stored.collection.id}".`
    );
  }

  const collectionAfter = {
    title: seed.collection.title,
    version: seed.collection.version,
    locale: seed.collection.locale,
  };
  const collectionChanged = stored.collection
    ? changedFieldsOf(stored.collection, { ...stored.collection, ...collectionAfter }, [
        'title',
        'version',
        'locale',
      ])
    : [];

  // Kept ones follow the file's, so the order stays contiguous and no two
  // documents are left claiming one place.
  const inFile = new Set(seed.documents.map((document) => document.id));
  const kept = removeAbsent ? [] : stored.rows.filter((row) => !inFile.has(row.slug));
  const documents = planKeyedImport<DocumentSeed, DocumentFields>({
    incoming: [
      ...seed.documents.map((document) => ({ key: document.id, value: document })),
      ...kept.map((row, index) => ({
        key: row.slug,
        value: { id: row.slug, ...documentFieldsOf(row), position: seed.documents.length + index },
      })),
    ],
    stored: stored.rows.map((row) => ({
      key: row.slug,
      fields: documentFieldsOf(row),
      revision: row.revision,
    })),
    diff,
    allFields: DOCUMENT_SNAPSHOT_FIELDS,
    toCreate: ({ id: _id, ...fields }) => fields,
    toUpdate: (_before, { id: _id, ...fields }) => fields,
    onAbsent: removeAbsent ? () => null : 'keep',
  });

  for (const change of documents.creates) {
    if (change.after?.requiresAcknowledgement) {
      refusals.push(
        `"${change.key}" is new and asks to be acknowledged, but which documents the gate asks people to agree to is fixed in code. Import it without "requiresAcknowledgement".`
      );
    }
    const broken = change.after && brokenSections(change.key, change.after.blocks);
    if (broken) refusals.push(broken);
  }
  for (const change of documents.updates) {
    const before = change.before!;
    const after = change.after!;
    const broken = brokenSections(change.key, after.blocks);
    if (broken) refusals.push(broken);
    if (before.requiresAcknowledgement !== after.requiresAcknowledgement) {
      refusals.push(
        `"${change.key}" changes whether it must be acknowledged, which is fixed in code, not in the file.`
      );
    }
    if (
      before.requiresAcknowledgement &&
      after.version === before.version &&
      textChanged(before, after)
    ) {
      refusals.push(
        `"${change.key}" changes words people have agreed to without a new version. Set its "version" to "${nextAcknowledgementVersion(before.version)}" (or any label not used before), and everyone will be asked to agree again.`
      );
    }
  }
  for (const change of documents.removals) {
    const readers = DOCUMENT_READERS[change.key] ?? [];
    if (readers.length > 0) {
      refusals.push(
        `"${change.key}" is missing from the file, and ${readers.join(', ')} render it, so it cannot be deleted.${KEEP_INSTEAD}`
      );
    }
    const opening = stored.openedBy.filter((resource) => resource.documentId === change.key);
    if (opening.length > 0) {
      refusals.push(
        `"${change.key}" is missing from the file, and ${opening.map((resource) => `the resource "${resource.id}"`).join(', ')} open it, so it cannot be deleted. Point those articles elsewhere first.${KEEP_INSTEAD}`
      );
    }
    const citing = stored.citedBy.filter((words) => words.documentId === change.key);
    if (citing.length > 0) {
      refusals.push(
        `"${change.key}" is missing from the file, and ${citing.map((words) => `the words for "${words.key}"`).join(', ')} cite it, so it cannot be deleted. Cite another document in those words first.${KEEP_INSTEAD}`
      );
    }
  }

  const sections: ImportPlanSection[] = [
    {
      ...toPlanSection('document', 'Documents', documents, 'delete'),
      kept: kept.map((row) => row.slug),
    },
  ];
  const writesCollection = collectionChanged.length > 0;
  if (writesCollection) {
    sections.unshift({
      entity: 'collection',
      label: 'Collection',
      creates: [],
      updates: [{ key: stored.collection!.id, changedFields: collectionChanged }],
      removals: [],
      removalKind: 'delete',
      unchanged: [],
      skippedRetired: [],
    });
  }

  return {
    plan: {
      collection: 'documents',
      sections,
      refusals,
      writesNothing: sectionsWriteNothing(sections),
    },
    documents,
    collection: stored.collection && { id: stored.collection.id, ...collectionAfter },
    collectionChanged,
  };
}

async function readStored(
  client: Pick<
    typeof prisma,
    'appDocumentCollection' | 'appFoundationalDocument' | 'appResource' | 'appResourceWords'
  >
): Promise<StoredDocuments> {
  const [collection, rows, resources, words] = await Promise.all([
    client.appDocumentCollection.findFirst({ orderBy: { createdAt: 'asc' } }),
    client.appFoundationalDocument.findMany({ orderBy: { position: 'asc' } }),
    client.appResource.findMany({ select: { slug: true, documentId: true } }),
    client.appResourceWords.findMany({
      where: { sourceCollection: WORDS_DOCUMENT_SOURCE },
      select: { key: true, sourceId: true },
    }),
  ]);
  return {
    collection: collection && {
      id: collection.slug,
      rowId: collection.id,
      title: collection.title,
      version: collection.version,
      locale: collection.locale,
    },
    rows,
    // By the foreign key, as the delete guard and the RESTRICT constraint read
    // it, then named: the plan compares names.
    openedBy: resources.flatMap(({ slug, documentId }) => {
      const opened = rows.find((row) => row.id === documentId);
      return opened ? [{ id: slug, documentId: opened.slug }] : [];
    }),
    citedBy: words.map(({ key, sourceId }) => ({ key, documentId: sourceId })),
  };
}

/** Parse a documents file with the seed's schema, naming every problem. */
export function parseDocumentsFile(raw: unknown): FoundationalDocumentsFile {
  return parseContentFile(foundationalDocumentsFileSchema, raw, 'foundational documents');
}

/** What a documents file would do, without doing it. */
export async function previewDocumentsImport(
  raw: unknown,
  removeAbsent: boolean
): Promise<ContentImportPlan> {
  return planDocumentsImport(parseDocumentsFile(raw), await readStored(prisma), removeAbsent).plan;
}

/**
 * Plan a documents file against the rows as they stand in `tx` and, unless the
 * plan carries refusals or changes nothing, write it. Returns the plan either
 * way: the caller decides what a refusal does. The single-file apply throws;
 * the content bundle (t-197) collects every section's refusals first.
 */
export async function writeDocumentsImport(
  tx: Tx,
  file: FoundationalDocumentsFile,
  removeAbsent: boolean,
  editorId: string
): Promise<ContentImportPlan> {
  const stored = await readStored(tx);
  const planned = planDocumentsImport(file, stored, removeAbsent);
  if (planned.plan.refusals.length > 0 || planned.plan.writesNothing) return planned.plan;

  if (planned.collectionChanged.length > 0 && planned.collection) {
    // The plan refuses a file for another collection, so this is the stored one.
    const { id: _slug, ...fields } = planned.collection;
    await tx.appDocumentCollection.update({
      where: { id: stored.collection!.rowId },
      data: fields,
    });
  }

  const storedId = idsBySlug(stored.rows, 'document');
  for (const change of planned.documents.removals) {
    await tx.appFoundationalDocument.delete({ where: { id: storedId(change.key) } });
    await tx.appContentDraft.deleteMany({
      where: { kind: DOCUMENT_DRAFT, itemSlug: change.key },
    });
  }

  // Park every document whose position changes before any lands, so a
  // create or a move never meets a place still held.
  const moving = planned.documents.updates.filter((change) =>
    change.changedFields.includes('position')
  );
  for (const [index, change] of moving.entries()) {
    await tx.appFoundationalDocument.update({
      where: { id: storedId(change.key) },
      data: { position: parkingPosition(index) },
    });
  }

  const collectionSlug = stored.collection!.id;
  const collectionId = stored.collection!.rowId;
  const created: { id: string; slug: string }[] = [];
  for (const change of planned.documents.creates) {
    created.push(
      await tx.appFoundationalDocument.create({
        data: { slug: change.key, collectionSlug, collectionId, ...change.after!, revision: 1 },
        select: { id: true, slug: true },
      })
    );
  }
  for (const change of planned.documents.updates) {
    await tx.appFoundationalDocument.update({
      where: { id: storedId(change.key) },
      data: { ...change.after!, revision: change.revision },
    });
  }

  const written = [...planned.documents.creates, ...planned.documents.updates];
  const writtenId = idsBySlug([...stored.rows, ...created], 'document');
  for (const change of written) {
    await tx.appFoundationalDocumentRevision.create({
      data: {
        documentSlug: change.key,
        documentId: writtenId(change.key),
        revision: change.revision,
        ...change.after!,
        changedFields: change.changedFields,
        origin: 'admin',
        editorId,
      },
    });
  }
  return planned.plan;
}

/** What a committed documents import owes: the knowledge mirror, when it wrote. */
export async function afterDocumentsImport(plan: ContentImportPlan): Promise<void> {
  if (!plan.writesNothing) await syncKnowledgeMirror();
}

/**
 * Apply a documents file. Re-plans inside the transaction against the rows as
 * they stand, refuses if that plan carries refusals, and returns the plan that
 * ran. Idempotent: a second apply of the same file plans nothing.
 */
export async function applyDocumentsImport(
  raw: unknown,
  removeAbsent: boolean,
  editorId: string
): Promise<ContentImportPlan> {
  const file = parseDocumentsFile(raw);
  const plan = await executeTransaction(
    (tx) => writeDocumentsImport(tx, file, removeAbsent, editorId),
    { timeout: IMPORT_TX_TIMEOUT_MS }
  );
  if (plan.refusals.length > 0) throw importRefused('documents', plan.refusals);
  await afterDocumentsImport(plan);
  return plan;
}
