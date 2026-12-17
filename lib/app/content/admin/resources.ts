/**
 * The resource library, edited in the admin (f-content-seeds t-91): its
 * collection row, every video, audio and article, and her words by key.
 *
 * ## Resources are retired, never deleted
 *
 * A conversation stores a resource suggestion by id and rebuilds its chip from
 * the library whenever the conversation is reloaded or replayed
 * (`lib/app/resources/suggest.ts`). Deleting a resource, or changing its id,
 * would make that chip vanish from history with no error. So:
 *
 * - **An id is never edited.** It is in the path, never in a body.
 * - **"Delete" retires.** `app_resource.retired` is the tombstone: the row
 *   stays, every surface that offers or lists the library stops showing it, the
 *   AI can no longer suggest it, and chip resolution still finds it
 *   (`getResourcesLibrary({ includeRetired: true })`). Retiring can be undone.
 *
 * The alternative the task allowed, counting the past suggestions that would
 * lose their chip and deleting anyway, was rejected: it tells the admin what
 * they are about to lose instead of not losing it, and the count needs a scan of
 * every turn's provenance JSON.
 *
 * A retired resource leaves the drawer's order: its position moves below zero
 * and the live ones close up, so a fresh export (live resources only, because
 * the file cannot say "retired") re-imports with no position changes.
 *
 * **Words** (her quote and paragraphs per key) are deleted outright, except
 * `default`, which every key without words of its own falls back to. Nothing
 * stores a words key, so there is no history to protect.
 *
 * @see lib/app/content/resource-store.ts — the reads every surface makes
 */

import type {
  AppResource,
  AppResourceRevision,
  AppResourceWords,
  AppResourceWordsRevision,
} from '@prisma/client';

import { ConflictError, NotFoundError, ValidationError } from '@/lib/api/errors';
import { prisma } from '@/lib/db/client';
import { executeTransaction } from '@/lib/db/utils';
import { idsBySlug } from '@/lib/app/content/row-ids';
import {
  getResourcesLibrary,
  RESOURCE_SNAPSHOT_FIELDS,
  WORDS_SNAPSHOT_FIELDS,
} from '@/lib/app/content/resource-store';
import {
  buildResourcesFileSchema,
  FIXED_RESOURCE_KEYS,
  provenanceSchema,
  type ResourcesFile,
  type ResourcesProvenance,
} from '@/lib/app/content/resources';
import {
  RESOURCE_KINDS,
  toResource,
  toWords,
  type ResourceKind,
  type ResourceRow,
  type ResourceWordsRow,
} from '@/lib/app/content/resource-view';
import { videoFieldsRefusal } from '@/lib/app/content/video-hosts';
import { resourcesFileFromLibrary, resourcesSeedFromFile } from '@/lib/app/content/content-files';
import { JOURNEY_MODULES } from '@/lib/app/journey/roster';
import {
  changedFieldsOf,
  planKeyedImport,
  type KeyedPlan,
} from '@/lib/app/content/admin/keyed-import';
import { RESOURCE_READERS } from '@/lib/app/content/admin/readers';
import {
  type ContentImportPlan,
  type ImportPlanSection,
  guardedRemoval,
  IMPORT_TX_TIMEOUT_MS,
  importRefused,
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
import type { FieldChanges } from '@/lib/app/content/admin/documents';
import type {
  ResourceCollectionEdit,
  ResourceEdit,
  WordsEdit,
} from '@/lib/app/content/admin/validation';

/**
 * Every field a resource revision records: the seed's set plus `retired`
 * (t-91). The seed's own list is left as it was, because the t-87 data
 * migration wrote revision 1 with exactly that set and a test pins the two
 * together; a retirement is an admin act, so only the admin's list names it.
 */
const RESOURCE_FIELDS = [...RESOURCE_SNAPSHOT_FIELDS, 'retired'] as const;

/** Every field a resource revision snapshots. */
export type ResourceFields = Omit<ResourceRow, 'slug' | 'documentSlug' | 'revision'> & {
  documentId: string | null;
  retired: boolean;
};
export type WordsFields = Omit<ResourceWordsRow, 'key' | 'revision'>;

/** One resource as the editor reads it: retired ones included. */
export interface ResourceAdminRow extends ResourceFields {
  id: string;
  revision: number;
}

export interface ResourcesAdminView {
  seeded: boolean;
  collection: {
    id: string;
    title: string;
    version: string;
    locale: string;
    provenance: ResourcesProvenance;
    updatedAt: string;
  } | null;
  /** Videos then articles, live ones in drawer order, then the retired. */
  resources: ResourceAdminRow[];
  words: (WordsFields & { key: string; revision: number })[];
  /** What a resource may relate to: a module id, `journey` or `situations`. */
  relatesToOptions: readonly string[];
  /** What a words key may be: a module id or a fixed key. */
  wordsKeyOptions: readonly string[];
  /** The foundational documents an article may open. */
  documentIds: readonly string[];
  readers: readonly string[];
}

export interface ResourceWriteResult {
  changed: string[];
  changes: FieldChanges;
  revision: number;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function resourceFieldsOf(
  row: Omit<ResourceRow, 'revision'> & { retired: boolean }
): ResourceFields {
  return {
    kind: row.kind,
    position: row.position,
    title: row.title,
    subtitle: row.subtitle,
    relatesTo: row.relatesTo,
    duration: row.duration,
    readingTime: row.readingTime,
    href: row.href,
    documentId: row.documentSlug,
    retired: row.retired,
  };
}

/** Resource fields as their row's columns: the document it opens is `documentSlug` there. */
function resourceColumnsOf({ documentId, ...fields }: ResourceFields) {
  return { ...fields, documentSlug: documentId };
}

function wordsFieldsOf(row: WordsFields): WordsFields {
  return {
    quote: row.quote,
    paragraphs: [...row.paragraphs],
    sourceCollection: row.sourceCollection,
    sourceId: row.sourceId,
  };
}

/** A words edit as its row's columns. */
function wordsFromEdit(edit: WordsEdit): WordsFields {
  return {
    quote: edit.quote,
    paragraphs: [...edit.paragraphs],
    sourceCollection: edit.source.collection,
    sourceId: edit.source.id,
  };
}

/** A resource edit as its row's content columns. */
function contentFromEdit(edit: ResourceEdit) {
  return {
    title: edit.title,
    subtitle: edit.subtitle,
    relatesTo: edit.relatesTo,
    duration: edit.kind === 'article' ? null : edit.duration,
    readingTime: edit.kind === 'article' ? edit.readingTime : null,
    href: 'href' in edit ? edit.href : null,
    documentId: 'documentId' in edit ? edit.documentId : null,
  };
}

function resourceDiff(before: ResourceFields, after: ResourceFields) {
  return changedFieldsOf(before, after, RESOURCE_FIELDS);
}

function wordsDiff(before: WordsFields, after: WordsFields) {
  return changedFieldsOf(before, after, WORDS_SNAPSHOT_FIELDS);
}

/** A stored kind with its article, for a message: "a video", "an audio piece", "an article". */
function aKind(kind: string): string {
  if (kind === 'audio') return 'an audio piece';
  return /^[aeiou]/.test(kind) ? `an ${kind}` : `a ${kind}`;
}

const RELATES_TO_OPTIONS: readonly string[] = [
  ...JOURNEY_MODULES.map((entry) => entry.id),
  'journey',
  'situations',
];
const WORDS_KEY_OPTIONS: readonly string[] = [
  ...JOURNEY_MODULES.map((entry) => entry.id),
  ...FIXED_RESOURCE_KEYS,
];

/**
 * Throw unless these fields are a resource the read path will serve, relating
 * to a key the journey has and opening a document that exists. Returns the
 * generated id of the document it opens (t-113), or null when it opens none.
 */
async function assertServable(tx: Tx, id: string, fields: ResourceFields): Promise<string | null> {
  const asRow: ResourceRow = { slug: id, ...resourceColumnsOf(fields), revision: 1 };
  try {
    toResource(asRow);
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : String(error));
  }
  if (fields.relatesTo !== null && !RELATES_TO_OPTIONS.includes(fields.relatesTo)) {
    throw new ValidationError(
      `"${fields.relatesTo}" is not a module on the journey, "journey" or "situations".`
    );
  }
  if (fields.documentId === null) return null;
  const document = await tx.appFoundationalDocument.findFirst({
    where: { slug: fields.documentId },
    select: { id: true },
  });
  if (!document)
    throw new ValidationError(`There is no foundational document "${fields.documentId}".`);
  return document.id;
}

/**
 * The passages of `fields` that do not occur, character for character, in the
 * foundational document they cite. Empty when they all do.
 *
 * The drawer presents these as her words, and the seed's are pinned verbatim
 * by `tests/unit/lib/app/content/resources.test.ts`. An admin edit is held to
 * the same rule here, at the write, against the document as stored now. A
 * passage citing the Values module cannot be checked: that file is seed input
 * with no table yet, and nothing at runtime may read it. The editor says so.
 */
export function unverbatimPassages(
  fields: WordsFields,
  document: { blocks: unknown } | null
): string[] {
  if (fields.sourceCollection !== 'foundational_documents') return [];
  const leaves: string[] = [];
  const collect = (value: unknown): void => {
    if (typeof value === 'string') leaves.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value !== null && typeof value === 'object') Object.values(value).forEach(collect);
  };
  collect(document?.blocks ?? []);
  return [fields.quote, ...fields.paragraphs].filter(
    (passage) => !leaves.some((leaf) => leaf.includes(passage))
  );
}

async function assertVerbatim(tx: Tx, key: string, fields: WordsFields): Promise<void> {
  if (fields.sourceCollection !== 'foundational_documents') return;
  const document = await tx.appFoundationalDocument.findFirst({
    where: { slug: fields.sourceId },
    select: { blocks: true },
  });
  if (!document) {
    throw new ValidationError(
      `The words for "${key}" cite "${fields.sourceId}", which is not one of her documents.`
    );
  }
  const missing = unverbatimPassages(fields, document);
  if (missing.length > 0) {
    throw new ValidationError(
      `The words for "${key}" are shown as hers, so each passage must appear word for word in "${fields.sourceId}". These do not: ${missing.map((passage) => `"${passage.slice(0, 80)}"`).join('; ')}.`,
      { reason: 'not_verbatim', passages: missing }
    );
  }
}

function assertWords(key: string, fields: WordsFields): void {
  if (!WORDS_KEY_OPTIONS.includes(key)) {
    throw new ValidationError(
      `"${key}" is not a module on the journey or one of ${FIXED_RESOURCE_KEYS.join(', ')}.`
    );
  }
  try {
    toWords({ key, ...fields, revision: 1 });
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : String(error));
  }
}

/** Where the next retired resource of a kind parks: below every other. */
function nextRetiredPosition(rows: readonly Pick<AppResource, 'position'>[]): number {
  return Math.min(0, ...rows.map((row) => row.position)) - 1;
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export async function getResourcesAdminView(): Promise<ResourcesAdminView> {
  const [collection, resources, words, documents] = await Promise.all([
    prisma.appResourceCollection.findFirst({ orderBy: { createdAt: 'asc' } }),
    prisma.appResource.findMany({ orderBy: [{ kind: 'asc' }, { position: 'asc' }] }),
    prisma.appResourceWords.findMany({ orderBy: { key: 'asc' } }),
    prisma.appFoundationalDocument.findMany({
      select: { slug: true },
      orderBy: { position: 'asc' },
    }),
  ]);
  const live = resources.filter((row) => !row.retired);
  const retired = resources.filter((row) => row.retired);
  const byKind = (rows: readonly AppResource[]) => [
    ...rows.filter((row) => row.kind === 'video'),
    ...rows.filter((row) => row.kind === 'audio'),
    ...rows.filter((row) => row.kind === 'article'),
  ];
  return {
    seeded: collection !== null,
    collection: collection && {
      id: collection.slug,
      title: collection.title,
      version: collection.version,
      locale: collection.locale,
      provenance: provenanceSchema.parse(collection.provenance),
      updatedAt: collection.updatedAt.toISOString(),
    },
    resources: [...byKind(live), ...byKind(retired)].map((row) => ({
      id: row.slug,
      revision: row.revision,
      ...resourceFieldsOf(row),
    })),
    words: words.map((row) => ({ key: row.key, revision: row.revision, ...wordsFieldsOf(row) })),
    relatesToOptions: RELATES_TO_OPTIONS,
    wordsKeyOptions: WORDS_KEY_OPTIONS,
    documentIds: documents.map((row) => row.slug),
    readers: RESOURCE_READERS,
  };
}

export async function listResourceHistory(id: string): Promise<RevisionEntry<ResourceFields>[]> {
  const resource = await prisma.appResource.findFirst({
    where: { slug: id },
    select: { id: true },
  });
  if (!resource) throw new NotFoundError(`There is no resource "${id}".`);
  const revisions = await prisma.appResourceRevision.findMany({
    where: { resourceId: resource.id },
    orderBy: { revision: 'desc' },
  });
  return toHistory(revisions, (row: AppResourceRevision) => resourceFieldsOf({ ...row, slug: id }));
}

export async function listWordsHistory(key: string): Promise<RevisionEntry<WordsFields>[]> {
  const words = await prisma.appResourceWords.findFirst({ where: { key }, select: { id: true } });
  if (!words) throw new NotFoundError(`There are no words for "${key}".`);
  const revisions = await prisma.appResourceWordsRevision.findMany({
    where: { wordsId: words.id },
    orderBy: { revision: 'desc' },
  });
  return toHistory(revisions, (row: AppResourceWordsRevision) => wordsFieldsOf(row));
}

// ─── Resource writes ────────────────────────────────────────────────────────

/**
 * Throw unless a video's link may be written: a new video, or one whose link
 * changes, must have a link a supported host plays in the page (t-119). A link
 * carried unchanged is not re-checked, so a video entered before then can still
 * have its title corrected. Only videos: audio takes any link (t-120).
 */
function assertPlayableVideoLink(before: ResourceFields | null, next: ResourceFields): void {
  const refusal = videoFieldsRefusal(before, next);
  if (refusal !== null) throw new ValidationError(refusal);
}

async function writeResource(
  id: string,
  toNext: (before: ResourceFields) => ResourceFields,
  revisionRead: number,
  editorId: string
): Promise<ResourceWriteResult> {
  return executeTransaction(async (tx) => {
    const row = await tx.appResource.findFirst({ where: { slug: id } });
    if (!row) throw new NotFoundError(`There is no resource "${id}".`);
    if (row.revision !== revisionRead)
      throw revisionMoved(`"${row.title}"`, row.revision, revisionRead);

    const before = resourceFieldsOf(row);
    const next = toNext(before);
    if (next.kind !== before.kind) {
      throw new ValidationError(
        `"${id}" is ${aKind(before.kind)}. Videos, audio and articles are offered in different places, so add a new one instead.`
      );
    }
    assertPlayableVideoLink(before, next);
    const documentId = await assertServable(tx, id, next);
    const changed = resourceDiff(before, next);
    if (changed.length === 0) return { changed, changes: {}, revision: row.revision };

    const revision = row.revision + 1;
    const { count } = await tx.appResource.updateMany({
      where: { id: row.id, revision: revisionRead },
      data: { ...resourceColumnsOf(next), documentId, revision },
    });
    if (count === 0)
      throw await revisionMovedNow(
        `"${row.title}"`,
        revisionRead,
        tx.appResource.findFirst({ where: { id: row.id }, select: { revision: true } })
      );
    await tx.appResourceRevision.create({
      data: {
        resourceSlug: id,
        resourceId: row.id,
        revision,
        ...resourceColumnsOf(next),
        changedFields: changed,
        origin: 'admin',
        editorId,
      },
    });
    return { changed, changes: toChanges(before, next, changed), revision };
  });
}

/** Save an edit to one resource's content. Its id, kind and place are not edited here. */
export function updateResource(
  id: string,
  edit: ResourceEdit,
  revisionRead: number,
  editorId: string
): Promise<ResourceWriteResult> {
  return writeResource(
    id,
    (before) => ({ ...before, kind: edit.kind, ...contentFromEdit(edit) }),
    revisionRead,
    editorId
  );
}

/** Put one resource's content back to an earlier revision, as a new revision. */
export async function restoreResourceRevision(
  id: string,
  revision: number,
  revisionRead: number,
  editorId: string
): Promise<ResourceWriteResult> {
  const resource = await prisma.appResource.findFirst({
    where: { slug: id },
    select: { id: true },
  });
  const past = resource
    ? await prisma.appResourceRevision.findUnique({
        where: { resourceId_revision: { resourceId: resource.id, revision } },
      })
    : null;
  if (!past) throw new NotFoundError(`The resource "${id}" has no revision ${revision}.`);
  return writeResource(
    id,
    (before) => ({
      ...before,
      title: past.title,
      subtitle: past.subtitle,
      relatesTo: past.relatesTo,
      duration: past.duration,
      readingTime: past.readingTime,
      href: past.href,
      documentId: past.documentSlug,
    }),
    revisionRead,
    editorId
  );
}

/**
 * Close up the live resources of one kind after one leaves (or before one
 * returns at the end), so live positions stay contiguous from 0.
 */
async function compactKind(
  tx: Tx,
  kind: string,
  excludingId: string,
  editorId: string
): Promise<void> {
  const live = await tx.appResource.findMany({
    where: { kind, retired: false, NOT: { id: excludingId } },
    orderBy: { position: 'asc' },
  });
  const moving = live.filter((row, index) => row.position !== index);
  for (const [index, row] of moving.entries()) {
    await tx.appResource.update({
      where: { id: row.id },
      data: { position: parkingPosition(index) },
    });
  }
  for (const row of moving) {
    const position = live.indexOf(row);
    const revision = row.revision + 1;
    await tx.appResource.update({ where: { id: row.id }, data: { position, revision } });
    await tx.appResourceRevision.create({
      data: {
        resourceSlug: row.slug,
        resourceId: row.id,
        revision,
        ...resourceColumnsOf(resourceFieldsOf(row)),
        position,
        changedFields: ['position'],
        origin: 'admin',
        editorId,
      },
    });
  }
}

/**
 * Retire or restore one resource. Retiring moves it below zero and closes the
 * gap it leaves; restoring puts it back at the end of its kind. See the file
 * header for why this is the only removal a resource has.
 */
export async function setResourceRetired(
  id: string,
  retired: boolean,
  revisionRead: number,
  editorId: string
): Promise<ResourceWriteResult> {
  return executeTransaction(async (tx) => {
    const row = await tx.appResource.findFirst({ where: { slug: id } });
    if (!row) throw new NotFoundError(`There is no resource "${id}".`);
    if (row.revision !== revisionRead)
      throw revisionMoved(`"${row.title}"`, row.revision, revisionRead);

    const before = resourceFieldsOf(row);
    if (before.retired === retired) return { changed: [], changes: {}, revision: row.revision };
    // Bringing one back makes it live again, so it must still be servable: the
    // module it relates to may have left the journey, or its document gone,
    // since it was retired.
    if (!retired) await assertServable(tx, id, before);

    const others = await tx.appResource.findMany({
      where: { kind: row.kind, NOT: { id: row.id } },
    });
    // Live positions are contiguous from 0, so the count of the other live
    // ones is the free place at the end.
    const position = retired
      ? nextRetiredPosition(others)
      : others.filter((other) => !other.retired).length;
    const next: ResourceFields = { ...before, retired, position };
    const changed = resourceDiff(before, next);
    const revision = row.revision + 1;

    const { count } = await tx.appResource.updateMany({
      where: { id: row.id, revision: revisionRead },
      data: { retired, position, revision },
    });
    if (count === 0)
      throw await revisionMovedNow(
        `"${row.title}"`,
        revisionRead,
        tx.appResource.findFirst({ where: { id: row.id }, select: { revision: true } })
      );
    await tx.appResourceRevision.create({
      data: {
        resourceSlug: id,
        resourceId: row.id,
        revision,
        ...resourceColumnsOf(next),
        changedFields: changed,
        origin: 'admin',
        editorId,
      },
    });
    if (retired) await compactKind(tx, row.kind, row.id, editorId);
    return { changed, changes: toChanges(before, next, changed), revision };
  });
}

/** Add a video, audio or article at the end of its kind. */
export async function createResource(
  id: string,
  edit: ResourceEdit,
  editorId: string
): Promise<{ id: string }> {
  return executeTransaction(async (tx) => {
    const collection = await tx.appResourceCollection.findFirst({
      select: { id: true, slug: true },
    });
    if (!collection) throw new NotFoundError('The resource library has not been seeded yet.');
    const clash = await tx.appResource.findFirst({
      where: { slug: id },
      select: { retired: true },
    });
    if (clash) {
      throw new ConflictError(
        clash.retired
          ? `"${id}" belongs to a retired resource. Restore it instead: past suggestions still name it.`
          : `There is already a resource "${id}".`,
        { reason: clash.retired ? 'retired' : 'exists' }
      );
    }
    const position = await tx.appResource.count({ where: { kind: edit.kind, retired: false } });
    const fields: ResourceFields = {
      kind: edit.kind,
      position,
      ...contentFromEdit(edit),
      retired: false,
    };
    assertPlayableVideoLink(null, fields);
    const documentId = await assertServable(tx, id, fields);
    const resource = await tx.appResource.create({
      data: {
        slug: id,
        collectionSlug: collection.slug,
        collectionId: collection.id,
        ...resourceColumnsOf(fields),
        documentId,
        revision: 1,
      },
      select: { id: true },
    });
    await tx.appResourceRevision.create({
      data: {
        resourceSlug: id,
        resourceId: resource.id,
        revision: 1,
        ...resourceColumnsOf(fields),
        changedFields: [...RESOURCE_FIELDS],
        origin: 'admin',
        editorId,
      },
    });
    return { id };
  });
}

/** Put the live resources of one kind in a new order. */
export async function reorderResources(
  kind: ResourceKind,
  order: readonly { id: string; revision: number }[],
  editorId: string
): Promise<{ moved: number }> {
  return executeTransaction(async (tx) => {
    const rows = await tx.appResource.findMany({
      where: { kind, retired: false },
      orderBy: { position: 'asc' },
    });
    const byId = new Map(rows.map((row) => [row.slug, row]));
    if (
      order.length !== rows.length ||
      new Set(order.map((entry) => entry.id)).size !== rows.length
    ) {
      throw new ValidationError(`A new order must name every live ${kind} exactly once.`);
    }
    for (const entry of order) {
      const row = byId.get(entry.id);
      if (!row) throw new NotFoundError(`There is no live ${kind} "${entry.id}".`);
      if (row.revision !== entry.revision)
        throw revisionMoved(`"${row.title}"`, row.revision, entry.revision);
    }
    const target = new Map(order.map((entry, index) => [entry.id, index]));
    const moving = rows.filter((row) => target.get(row.slug) !== row.position);
    for (const [index, row] of moving.entries()) {
      await tx.appResource.update({
        where: { id: row.id },
        data: { position: parkingPosition(index) },
      });
    }
    for (const row of moving) {
      const position = target.get(row.slug)!;
      const revision = row.revision + 1;
      await tx.appResource.update({ where: { id: row.id }, data: { position, revision } });
      await tx.appResourceRevision.create({
        data: {
          resourceSlug: row.slug,
          resourceId: row.id,
          revision,
          ...resourceColumnsOf(resourceFieldsOf(row)),
          position,
          changedFields: ['position'],
          origin: 'admin',
          editorId,
        },
      });
    }
    return { moved: moving.length };
  });
}

// ─── Words writes ───────────────────────────────────────────────────────────

async function writeWords(
  key: string,
  toNext: (before: WordsFields) => WordsFields,
  revisionRead: number,
  editorId: string
): Promise<ResourceWriteResult> {
  return executeTransaction(async (tx) => {
    const row = await tx.appResourceWords.findFirst({ where: { key } });
    if (!row) throw new NotFoundError(`There are no words for "${key}".`);
    if (row.revision !== revisionRead)
      throw revisionMoved(`The words for "${key}"`, row.revision, revisionRead);
    const before = wordsFieldsOf(row);
    const next = toNext(before);
    assertWords(key, next);
    await assertVerbatim(tx, key, next);
    const changed = wordsDiff(before, next);
    if (changed.length === 0) return { changed, changes: {}, revision: row.revision };
    const revision = row.revision + 1;
    const { count } = await tx.appResourceWords.updateMany({
      where: { id: row.id, revision: revisionRead },
      data: { ...next, revision },
    });
    if (count === 0)
      throw await revisionMovedNow(
        `The words for "${key}"`,
        revisionRead,
        tx.appResourceWords.findFirst({ where: { id: row.id }, select: { revision: true } })
      );
    await tx.appResourceWordsRevision.create({
      data: {
        wordsKey: key,
        wordsId: row.id,
        revision,
        ...next,
        changedFields: changed,
        origin: 'admin',
        editorId,
      },
    });
    return { changed, changes: toChanges(before, next, changed), revision };
  });
}

export function updateWords(
  key: string,
  edit: WordsEdit,
  revisionRead: number,
  editorId: string
): Promise<ResourceWriteResult> {
  return writeWords(key, () => wordsFromEdit(edit), revisionRead, editorId);
}

export async function restoreWordsRevision(
  key: string,
  revision: number,
  revisionRead: number,
  editorId: string
): Promise<ResourceWriteResult> {
  const words = await prisma.appResourceWords.findFirst({ where: { key }, select: { id: true } });
  const past = words
    ? await prisma.appResourceWordsRevision.findUnique({
        where: { wordsId_revision: { wordsId: words.id, revision } },
      })
    : null;
  if (!past) throw new NotFoundError(`The words for "${key}" have no revision ${revision}.`);
  return writeWords(key, () => wordsFieldsOf(past), revisionRead, editorId);
}

/** Give a key words of its own. */
export async function createWords(
  key: string,
  edit: WordsEdit,
  editorId: string
): Promise<{ key: string }> {
  return executeTransaction(async (tx) => {
    const collection = await tx.appResourceCollection.findFirst({
      select: { id: true, slug: true },
    });
    if (!collection) throw new NotFoundError('The resource library has not been seeded yet.');
    const fields = wordsFromEdit(edit);
    assertWords(key, fields);
    await assertVerbatim(tx, key, fields);
    const clash = await tx.appResourceWords.findFirst({ where: { key }, select: { key: true } });
    if (clash)
      throw new ConflictError(`"${key}" already has words. Edit them instead.`, {
        reason: 'exists',
      });
    const words = await tx.appResourceWords.create({
      data: {
        key,
        collectionSlug: collection.slug,
        collectionId: collection.id,
        ...fields,
        revision: 1,
      },
      select: { id: true },
    });
    await tx.appResourceWordsRevision.create({
      data: {
        wordsKey: key,
        wordsId: words.id,
        revision: 1,
        ...fields,
        changedFields: [...WORDS_SNAPSHOT_FIELDS],
        origin: 'admin',
        editorId,
      },
    });
    return { key };
  });
}

/**
 * Remove a key's words, so it falls back to `default`'s. `default` itself cannot
 * be removed: every key without words of its own reads it.
 */
export async function deleteWords(
  key: string,
  revisionRead: number
): Promise<{ removed: WordsFields }> {
  if (key === 'default') {
    throw guardedRemoval(
      'The default words',
      ['every module and key without words of its own'],
      'Edit them instead.'
    );
  }
  return executeTransaction(async (tx) => {
    const row = await tx.appResourceWords.findFirst({ where: { key } });
    if (!row) throw new NotFoundError(`There are no words for "${key}".`);
    if (row.revision !== revisionRead)
      throw revisionMoved(`The words for "${key}"`, row.revision, revisionRead);
    await tx.appResourceWords.delete({ where: { id: row.id } });
    return { removed: wordsFieldsOf(row) };
  });
}

/** Save the library's own fields, including its sign-off provenance. Locked on `updatedAt`. */
export async function updateResourceCollection(
  edit: ResourceCollectionEdit,
  updatedAtRead: string
): Promise<{ changed: string[]; changes: FieldChanges }> {
  return executeTransaction(async (tx) => {
    const collection = await tx.appResourceCollection.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!collection) throw new NotFoundError('The resource library has not been seeded yet.');
    if (collection.updatedAt.toISOString() !== updatedAtRead) throw staleRow('The library');
    const before = {
      title: collection.title,
      version: collection.version,
      locale: collection.locale,
      provenance: provenanceSchema.parse(collection.provenance),
    };
    const changed = changedFieldsOf(before, edit, ['title', 'version', 'locale', 'provenance']);
    if (changed.length === 0) return { changed, changes: {} };
    const { count } = await tx.appResourceCollection.updateMany({
      where: { id: collection.id, updatedAt: collection.updatedAt },
      data: edit,
    });
    if (count === 0) throw staleRow('The library');
    return { changed, changes: toChanges(before, edit, changed) };
  });
}

// ─── Export ─────────────────────────────────────────────────────────────────

export function resourcesExportFilename(now: Date): string {
  return `lelanea-resources-${now.toISOString().slice(0, 10)}.json`;
}

/**
 * The file schema, checked against the roster's modules and the stored
 * documents. `client` is the transaction when the documents a file may open are
 * being written in the same one: the content bundle (t-197) applies its
 * documents first and parses resources after, so an article opening a document
 * the same bundle adds is accepted.
 */
async function resourcesFileSchema(
  client: Pick<typeof prisma, 'appFoundationalDocument'> = prisma
) {
  const documents = await client.appFoundationalDocument.findMany({ select: { slug: true } });
  return buildResourcesFileSchema({
    moduleIds: new Set(JOURNEY_MODULES.map((entry) => entry.id)),
    documentIds: new Set(documents.map((row) => row.slug)),
  });
}

/** The live library as a resources file, checked with the seed's schema. Retired resources are not in it. */
export async function exportResourcesFile(): Promise<ResourcesFile> {
  const collection = await prisma.appResourceCollection.findFirst({ select: { slug: true } });
  if (!collection) {
    throw new ConflictError(
      'There is nothing to export: the resource library has not been seeded.',
      {
        reason: 'nothing_to_export',
      }
    );
  }
  const parsed = (await resourcesFileSchema()).safeParse(
    resourcesFileFromLibrary(await getResourcesLibrary())
  );
  if (!parsed.success) {
    throw new ConflictError(
      `The stored library cannot be written as a file: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.')} — ${issue.message}`)
        .join('; ')}.`,
      { reason: 'unexportable' }
    );
  }
  return parsed.data;
}

// ─── Import ─────────────────────────────────────────────────────────────────

interface StoredResources {
  collection: {
    id: string;
    slug: string;
    title: string;
    version: string;
    locale: string;
    provenance: unknown;
  } | null;
  resources: readonly AppResource[];
  words: readonly AppResourceWords[];
  /** Her documents' blocks, which a words passage citing one must occur in. */
  documents: readonly { id: string; slug: string; blocks: unknown }[];
}

interface ResourcesImport {
  plan: ContentImportPlan;
  collectionChanged: string[];
  collectionAfter: {
    title: string;
    version: string;
    locale: string;
    provenance: ResourcesProvenance;
  };
  resources: KeyedPlan<ResourceFields>;
  words: KeyedPlan<WordsFields>;
}

/**
 * What a resources file would do. Pure. A live resource the file leaves out is
 * kept, after the file's own of its kind in their stored order, and so is a
 * words key it leaves out (t-100). With `removeAbsent` the file is the whole
 * live library instead: a live resource it omits is retired (never deleted),
 * and a words key it omits is removed. A retired one it names is left retired
 * either way.
 */
export function planResourcesImport(
  file: ResourcesFile,
  stored: StoredResources,
  removeAbsent: boolean
): ResourcesImport {
  const seed = resourcesSeedFromFile(file);
  const refusals: string[] = [];
  if (!stored.collection)
    refusals.push('The resource library has not been seeded, so there is nothing to import into.');

  // A file naming a resource retired here leaves it retired (a file cannot say
  // "retired", so it cannot mean "bring it back"). It is taken out before the
  // live ones are numbered, so they stay contiguous and a fresh export of the
  // result re-imports with no position changes.
  const retiredHere = new Set(stored.resources.filter((row) => row.retired).map((row) => row.slug));
  const namedRetired = seed.resources
    .filter((row) => retiredHere.has(row.slug))
    .map((row) => row.slug);
  // A kept resource follows the file's own of its kind, so each kind's order
  // stays contiguous from zero and no two resources claim one place.
  const inFile = new Set(seed.resources.map((row) => row.slug));
  const kept = removeAbsent
    ? []
    : stored.resources.filter((row) => !row.retired && !inFile.has(row.slug));
  const liveIncoming = RESOURCE_KINDS.flatMap((kind) =>
    [
      ...seed.resources.filter((row) => row.kind === kind && !retiredHere.has(row.slug)),
      ...kept.filter((row) => row.kind === kind),
    ].map((row, position) => ({ ...row, position }))
  );

  // Retired rows park below zero, one below another, in the order they retire.
  let retiredBelow = Math.min(0, ...stored.resources.map((row) => row.position));
  const resources = planKeyedImport<Omit<ResourceRow, 'revision'>, ResourceFields>({
    incoming: liveIncoming.map((row) => ({ key: row.slug, value: row })),
    stored: stored.resources.map((row) => ({
      key: row.slug,
      fields: resourceFieldsOf(row),
      revision: row.revision,
      retired: row.retired,
    })),
    diff: resourceDiff,
    allFields: RESOURCE_FIELDS,
    toCreate: (row) => resourceFieldsOf({ ...row, retired: false }),
    toUpdate: (_before, row) => resourceFieldsOf({ ...row, retired: false }),
    onAbsent: removeAbsent
      ? (before) => ({ ...before, retired: true, position: --retiredBelow })
      : 'keep',
  });
  resources.skippedRetired.push(...namedRetired);
  // A video the file adds, or whose link it changes, must play in the page
  // (t-119). One it carries unchanged is not re-checked, so a library holding a
  // video from before then still round-trips.
  for (const change of [...resources.creates, ...resources.updates]) {
    const refusal = change.after ? videoFieldsRefusal(change.before ?? null, change.after) : null;
    if (refusal !== null) refusals.push(`"${change.key}": ${refusal}`);
  }
  for (const change of resources.updates) {
    if (change.before && change.after && change.before.kind !== change.after.kind) {
      refusals.push(
        `"${change.key}" is ${aKind(change.before.kind)} here and ${aKind(change.after.kind)} in the file. Give the new one its own id.`
      );
    }
  }

  const words = planKeyedImport<Omit<ResourceWordsRow, 'revision'>, WordsFields>({
    incoming: seed.words.map((row) => ({ key: row.key, value: row })),
    stored: stored.words.map((row) => ({
      key: row.key,
      fields: wordsFieldsOf(row),
      revision: row.revision,
    })),
    diff: wordsDiff,
    allFields: WORDS_SNAPSHOT_FIELDS,
    toCreate: (row) => wordsFieldsOf(row),
    toUpdate: (_before, row) => wordsFieldsOf(row),
    onAbsent: removeAbsent ? () => null : 'keep',
  });
  const documentsById = new Map(stored.documents.map((document) => [document.slug, document]));
  for (const change of [...words.creates, ...words.updates]) {
    const missing = unverbatimPassages(
      change.after!,
      documentsById.get(change.after!.sourceId) ?? null
    );
    if (missing.length > 0) {
      refusals.push(
        `The words for "${change.key}" are shown as hers, but ${missing.length} passage(s) do not appear word for word in "${change.after!.sourceId}".`
      );
    }
  }

  const collectionAfter = {
    title: seed.collection.title,
    version: seed.collection.version,
    locale: seed.collection.locale,
    provenance: provenanceSchema.parse(seed.collection.provenance),
  };
  const collectionChanged = stored.collection
    ? changedFieldsOf(
        {
          title: stored.collection.title,
          version: stored.collection.version,
          locale: stored.collection.locale,
          provenance: provenanceSchema.parse(stored.collection.provenance),
        },
        collectionAfter,
        ['title', 'version', 'locale', 'provenance']
      )
    : [];

  const sections: ImportPlanSection[] = [
    {
      ...toPlanSection('resource', 'Videos, audio and articles', resources, 'retire'),
      kept: kept.map((row) => row.slug),
    },
    toPlanSection('words', 'Her words', words, 'delete', true),
  ];
  if (collectionChanged.length > 0 && stored.collection) {
    sections.unshift({
      entity: 'collection',
      label: 'Library',
      creates: [],
      updates: [{ key: stored.collection.slug, changedFields: collectionChanged }],
      removals: [],
      removalKind: 'delete',
      unchanged: [],
      skippedRetired: [],
    });
  }
  return {
    plan: {
      collection: 'resources',
      sections,
      refusals,
      writesNothing: sectionsWriteNothing(sections),
    },
    collectionChanged,
    collectionAfter,
    resources,
    words,
  };
}

async function readStored(
  client: Pick<
    typeof prisma,
    'appResourceCollection' | 'appResource' | 'appResourceWords' | 'appFoundationalDocument'
  >
): Promise<StoredResources> {
  const [collection, resources, words, documents] = await Promise.all([
    client.appResourceCollection.findFirst({ orderBy: { createdAt: 'asc' } }),
    client.appResource.findMany({ orderBy: [{ kind: 'asc' }, { position: 'asc' }] }),
    client.appResourceWords.findMany({ orderBy: { key: 'asc' } }),
    client.appFoundationalDocument.findMany({ select: { id: true, slug: true, blocks: true } }),
  ]);
  return { collection, resources, words, documents };
}

/** Parse the file with the seed's schema, naming every problem. */
export async function parseResourcesFile(
  raw: unknown,
  client: Pick<typeof prisma, 'appFoundationalDocument'> = prisma
): Promise<ResourcesFile> {
  return parseContentFile(await resourcesFileSchema(client), raw, 'resources');
}

export async function previewResourcesImport(
  raw: unknown,
  removeAbsent: boolean
): Promise<ContentImportPlan> {
  return planResourcesImport(await parseResourcesFile(raw), await readStored(prisma), removeAbsent)
    .plan;
}

/**
 * Plan a resources file against the rows as they stand in `tx` and, unless the
 * plan carries refusals or changes nothing, write it. Returns the plan either
 * way: the single-file apply throws on a refusal, and the content bundle
 * (t-197) collects every section's refusals before it decides.
 */
export async function writeResourcesImport(
  tx: Tx,
  file: ResourcesFile,
  removeAbsent: boolean,
  editorId: string
): Promise<ContentImportPlan> {
  const stored = await readStored(tx);
  const planned = planResourcesImport(file, stored, removeAbsent);
  if (planned.plan.refusals.length > 0 || planned.plan.writesNothing) return planned.plan;
  const collectionSlug = stored.collection!.slug;
  const collectionId = stored.collection!.id;
  const documentId = idsBySlug(stored.documents, 'foundational document');
  // The file was checked against the documents before this transaction
  // opened; one deleted since is the file's problem, not a server fault.
  const documentIdOf = (fields: ResourceFields) => {
    if (fields.documentId === null) return null;
    try {
      return documentId(fields.documentId);
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : String(error));
    }
  };
  const storedResourceId = idsBySlug(stored.resources, 'resource');
  const storedWords = stored.words.map(({ id, key }) => ({ id, slug: key }));
  const storedWordsId = idsBySlug(storedWords, 'resource words');

  if (planned.collectionChanged.length > 0) {
    await tx.appResourceCollection.update({
      where: { id: collectionId },
      data: planned.collectionAfter,
    });
  }

  // Park everything that moves before anything lands: retirements to
  // their place below zero, moving updates out of the way.
  for (const change of planned.resources.removals) {
    await tx.appResource.update({
      where: { id: storedResourceId(change.key) },
      data: { position: change.after!.position },
    });
  }
  const moving = planned.resources.updates.filter((change) =>
    change.changedFields.includes('position')
  );
  for (const [index, change] of moving.entries()) {
    await tx.appResource.update({
      where: { id: storedResourceId(change.key) },
      data: { position: parkingPosition(index) },
    });
  }
  const createdResources: { id: string; slug: string }[] = [];
  for (const change of planned.resources.creates) {
    createdResources.push(
      await tx.appResource.create({
        data: {
          slug: change.key,
          collectionSlug,
          collectionId,
          ...resourceColumnsOf(change.after!),
          documentId: documentIdOf(change.after!),
          revision: 1,
        },
        select: { id: true, slug: true },
      })
    );
  }
  const resourceId = idsBySlug([...stored.resources, ...createdResources], 'resource');
  for (const change of [...planned.resources.updates, ...planned.resources.removals]) {
    await tx.appResource.update({
      where: { id: resourceId(change.key) },
      data: {
        ...resourceColumnsOf(change.after!),
        documentId: documentIdOf(change.after!),
        revision: change.revision,
      },
    });
  }
  for (const change of [
    ...planned.resources.creates,
    ...planned.resources.updates,
    ...planned.resources.removals,
  ]) {
    await tx.appResourceRevision.create({
      data: {
        resourceSlug: change.key,
        resourceId: resourceId(change.key),
        revision: change.revision,
        ...resourceColumnsOf(change.after!),
        changedFields: change.changedFields,
        origin: 'admin',
        editorId,
      },
    });
  }

  for (const change of planned.words.removals) {
    await tx.appResourceWords.delete({ where: { id: storedWordsId(change.key) } });
  }
  const createdWords: { id: string; slug: string }[] = [];
  for (const change of planned.words.creates) {
    const created = await tx.appResourceWords.create({
      data: { key: change.key, collectionSlug, collectionId, ...change.after!, revision: 1 },
      select: { id: true },
    });
    createdWords.push({ id: created.id, slug: change.key });
  }
  const wordsId = idsBySlug([...storedWords, ...createdWords], 'resource words');
  for (const change of planned.words.updates) {
    await tx.appResourceWords.update({
      where: { id: wordsId(change.key) },
      data: { ...change.after!, revision: change.revision },
    });
  }
  for (const change of [...planned.words.creates, ...planned.words.updates]) {
    await tx.appResourceWordsRevision.create({
      data: {
        wordsKey: change.key,
        wordsId: wordsId(change.key),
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

/** Apply a resources file. Re-planned in the transaction; idempotent. */
export async function applyResourcesImport(
  raw: unknown,
  removeAbsent: boolean,
  editorId: string
): Promise<ContentImportPlan> {
  const file = await parseResourcesFile(raw);
  const plan = await executeTransaction(
    (tx) => writeResourcesImport(tx, file, removeAbsent, editorId),
    { timeout: IMPORT_TX_TIMEOUT_MS }
  );
  if (plan.refusals.length > 0) throw importRefused('resources', plan.refusals);

  return plan;
}
