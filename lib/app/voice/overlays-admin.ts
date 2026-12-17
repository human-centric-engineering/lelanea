/**
 * Her register overlays, edited in the admin (f-content-seeds t-92): each
 * situation's beats, the two blocks that belong to no one situation, their
 * sign-off, their history, and the file round-trip.
 *
 * The only writer after the seed. The rows are what every voice turn reads
 * (`getVoiceOverlays`, no cache of its own), so a save here is what the next
 * turn's prompt carries — within the 60s `buildContext` already caches a block
 * for, and nothing longer.
 *
 * ## Sign-off
 *
 * The same rule as the crisis copy: **any change to the words returns the thing
 * to `draft`**, and only a sign-off moves it to `signed_off`. A sign-off names
 * the revision it read, so nobody signs off words they did not see, and it is
 * itself a revision (`changedFields: ['status']`), so the history says who
 * signed what off, when. A move in the order is not a change to the words and
 * leaves a sign-off standing: the position decides nothing a model reads.
 *
 * ## Removal
 *
 * Deleting a situation is allowed, and the admin is told first which contexts
 * select it ({@link overlaySelectors}). It is not refused: a context whose
 * situation has gone falls back to the core-only block, which is the safe
 * direction (`lib/app/voice/overlays.ts`), and the person deleting it is the one
 * deciding that. The last one is refused, because the file format cannot hold
 * a set with none. The audit entry keeps the removed words; the history goes
 * with the row.
 *
 * ## Import keeps by default
 *
 * A file adds and updates. A stored situation the file leaves out is kept
 * unless the import is asked to remove it (the owner's ruling, 2026-09-24):
 * preview and apply take the same flag, so what was previewed is what runs.
 *
 * @see lib/app/content/voice-overlay-store.ts — the read every turn makes
 * @see .context/app/voice.md
 */

import type { AppVoiceOverlay, AppVoiceOverlaySet } from '@prisma/client';
import type { z } from 'zod';

import { ConflictError, NotFoundError } from '@/lib/api/errors';
import { prisma } from '@/lib/db/client';
import { executeTransaction } from '@/lib/db/utils';
import { isRecord } from '@/lib/utils';
import { voiceOverlaysFileSchema, type VoiceOverlaysFile } from '@/lib/app/content/schemas';
import {
  VOICE_OVERLAY_SET_ID,
  VOICE_OVERLAY_SET_SNAPSHOT_FIELDS,
  VOICE_OVERLAY_SNAPSHOT_FIELDS,
} from '@/lib/app/content/voice-overlay-store';
import {
  storedCoreOnlySchema,
  storedExemplarsSchema,
  storedProvenanceSchema,
  toVoiceOverlays,
  type VoiceContentStatus,
} from '@/lib/app/content/voice-overlay-view';
import {
  changedFieldsOf,
  planKeyedImport,
  type KeyedPlan,
} from '@/lib/app/content/admin/keyed-import';
import {
  importRefused,
  parkingPosition,
  parseContentFile,
  revisionMoved,
  sectionsWriteNothing,
  toHistory,
  toPlanSection,
  type ContentImportPlan,
  type ImportPlanSection,
  type RevisionEntry,
} from '@/lib/app/content/admin/shared';
import { idsBySlug } from '@/lib/app/content/row-ids';
import { SEAT_SITUATIONS } from '@/lib/app/voice/context-contributor';
import { parseRegister } from '@/lib/app/voice/register';
import {
  describeLeaning,
  leaningBoundsSchema,
  leaningDimension,
  type LeaningBounds,
} from '@/lib/app/voice/leanings';
import {
  LEANING_FRAMING_SITUATION,
  isLeaningSituation,
  leaningOfSituation,
} from '@/lib/app/voice/leanings-select';
import { CONVERSATION_SEAT } from '@/lib/app/conversation/seats';
import type {
  OverlayCreate,
  OverlayEdit,
  OverlaySetEdit,
} from '@/lib/validations/app-voice-content';

const IMPORT_TX_TIMEOUT_MS = 30_000;

type Tx = Parameters<Parameters<typeof executeTransaction>[0]>[0];

/**
 * The set's generated id and name, or `null` before it is seeded (t-114): its
 * revisions and overlays point at the id, so a read of either starts here.
 */
function findOverlaySet(client: Pick<Tx, 'appVoiceOverlaySet'>) {
  return client.appVoiceOverlaySet.findFirst({
    where: { slug: VOICE_OVERLAY_SET_ID },
    select: { id: true, slug: true },
  });
}
type FieldChanges = Record<string, { from: unknown; to: unknown }>;
const NO_CHANGES: FieldChanges = {};

// ─── Shapes ─────────────────────────────────────────────────────────────────

/**
 * The set's stored words: everything a revision records but its status. The
 * JSON blocks are the schemas' own types — type aliases, which Prisma's JSON
 * input accepts where the view's interfaces are refused.
 */
export type OverlaySetWords = {
  title: string;
  version: string;
  locale: string;
  provenance: z.infer<typeof storedProvenanceSchema>;
  exemplars: z.infer<typeof storedExemplarsSchema>;
  coreOnly: z.infer<typeof storedCoreOnlySchema>;
  /**
   * The leaning bounds (t-135). Always present on the set itself; `null` only
   * on a revision written before the set had them, and a write never stores
   * `null` — it keeps the bounds it finds (see `writeSet`).
   */
  leanings: LeaningBounds | null;
};

/** One overlay's stored words, and its place in the order. */
export interface OverlayWords {
  position: number;
  label: string;
  /** The file's `when`. Never reaches a prompt. */
  reviewerNote: string;
  heading: string;
  lines: string[];
  exemplarQuery: string;
}

const SET_WORD_FIELDS = VOICE_OVERLAY_SET_SNAPSHOT_FIELDS.filter(
  (field): field is Exclude<typeof field, 'status'> => field !== 'status'
);
const OVERLAY_WORD_FIELDS = VOICE_OVERLAY_SNAPSHOT_FIELDS.filter(
  (field): field is Exclude<typeof field, 'status'> => field !== 'status'
);

interface Signed {
  status: VoiceContentStatus;
  signedOffAt: Date | null;
  revision: number;
}

export interface OverlaySetAdminRow extends OverlaySetWords, Signed {
  /** The set's authored name (its `slug`), as the file carries it. */
  id: string;
}

export interface OverlayAdminRow extends Signed {
  situation: string;
  position: number;
  label: string;
  when: string;
  heading: string;
  lines: string[];
  exemplarQuery: string;
  /** The contexts that select this situation, named before a delete. */
  selectedBy: string[];
}

export interface OverlaysAdminView {
  seeded: boolean;
  /**
   * Why the stored rows cannot be served, or `null` when they can. Non-null
   * means every voice turn is going without a register (the contributor logs
   * and composes nothing), so the page says so.
   */
  unservable: string | null;
  set: OverlaySetAdminRow | null;
  overlays: OverlayAdminRow[];
}

export interface VoiceWriteResult {
  changed: string[];
  changes: FieldChanges;
  revision: number;
  status: VoiceContentStatus;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function statusOf(raw: string): VoiceContentStatus {
  if (raw === 'draft' || raw === 'signed_off') return raw;
  throw new Error(`Unknown voice content status "${raw}"`);
}

/** The set row's words, validated as the read path validates them. */
function setWordsOf(row: {
  title: string;
  version: string;
  locale: string;
  provenance: unknown;
  exemplars: unknown;
  coreOnly: unknown;
  leanings: unknown;
}): OverlaySetWords {
  return {
    title: row.title,
    version: row.version,
    locale: row.locale,
    provenance: storedProvenanceSchema.parse(row.provenance),
    exemplars: storedExemplarsSchema.parse(row.exemplars),
    coreOnly: storedCoreOnlySchema.parse(row.coreOnly),
    leanings: row.leanings === null ? null : leaningBoundsSchema.parse(row.leanings),
  };
}

/**
 * The words a write stores: bounds left out (an import that carries none) or
 * read from a revision older than them are the bounds already stored, never
 * `null`. A `null` would lock every dial at rest, which nobody asked for.
 */
function withStoredLeanings(
  next: OverlaySetWords,
  before: OverlaySetWords
): OverlaySetWords & { leanings: LeaningBounds } {
  const leanings = next.leanings ?? before.leanings;
  if (!leanings) {
    // Unreachable once the bounds migration has run: the set's column is NOT NULL.
    throw new Error('The overlay set has no leaning bounds to keep.');
  }
  return { ...next, leanings };
}

function overlayWordsOf(row: {
  position: number;
  label: string;
  reviewerNote: string;
  heading: string;
  lines: string[];
  exemplarQuery: string;
}): OverlayWords {
  return {
    position: row.position,
    label: row.label,
    reviewerNote: row.reviewerNote,
    heading: row.heading,
    lines: [...row.lines],
    exemplarQuery: row.exemplarQuery,
  };
}

function toChanges<F extends object>(before: F, after: F, changed: readonly (keyof F & string)[]) {
  return Object.fromEntries(
    changed.map((field) => [field, { from: before[field], to: after[field] }])
  );
}

/**
 * The contexts that select a situation, in words an admin reads.
 *
 * From the one map that pins a seat to a situation (`SEAT_SITUATIONS`), so a
 * seat added there is named here without an edit. The admin chat is listed for
 * every situation, because it sends whatever situation it is asked for.
 *
 * A leaning row (f-leanings t-136) is not a situation: no request selects it,
 * the admin chat's included. It is chosen by a person's own setting, on the
 * facilitator seat, and is named that way.
 */
export function overlaySelectors(situation: string): string[] {
  if (isLeaningSituation(situation)) return leaningSelectors(situation);
  const seats = [...SEAT_SITUATIONS]
    .filter(([, selected]) => selected === situation)
    .map(([seat]) => `the ${seat} seat, on every turn a person takes there`);
  // A register is selected by the facilitator seat, from the person's module
  // or a recent crisis (f-registers t-125), rather than pinned to a seat.
  const register = parseRegister(situation);
  const registers =
    register === null
      ? []
      : [`the ${CONVERSATION_SEAT} seat, whenever a turn is steered to the ${register} register`];
  return [...seats, ...registers, 'the admin chat, when it is asked for this situation'];
}

function leaningSelectors(situation: string): string[] {
  if (situation === LEANING_FRAMING_SITUATION) {
    return [
      `the ${CONVERSATION_SEAT} seat, above the person's leanings, whenever a turn carries one (without it, no leaning applies)`,
    ];
  }
  const leaning = leaningOfSituation(situation);
  if (leaning === null) return [];
  const dimension = leaningDimension(leaning.key);
  return [
    `the ${CONVERSATION_SEAT} seat, when a person has set ${dimension.left} ↔ ${dimension.right} to "${describeLeaning(dimension, leaning.stop)}"`,
  ];
}

function describeUnservable(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function toSetAdminRow(row: AppVoiceOverlaySet): OverlaySetAdminRow {
  return {
    id: row.slug,
    ...setWordsOf(row),
    status: statusOf(row.status),
    signedOffAt: row.signedOffAt,
    revision: row.revision,
  };
}

function toOverlayAdminRow(row: AppVoiceOverlay): OverlayAdminRow {
  return {
    situation: row.situation,
    position: row.position,
    label: row.label,
    when: row.reviewerNote,
    heading: row.heading,
    lines: [...row.lines],
    exemplarQuery: row.exemplarQuery,
    status: statusOf(row.status),
    signedOffAt: row.signedOffAt,
    revision: row.revision,
    selectedBy: overlaySelectors(row.situation),
  };
}

function notSeeded(): ConflictError {
  return new ConflictError(
    'The voice overlays have not been seeded, so there is nothing to edit. Run `npm run db:seed`.',
    { reason: 'not_seeded' }
  );
}

// ─── Reads ──────────────────────────────────────────────────────────────────

/** The set and its overlays as stored, for the Voice page. */
export async function getOverlaysAdminView(): Promise<OverlaysAdminView> {
  const set = await prisma.appVoiceOverlaySet.findFirst({
    where: { slug: VOICE_OVERLAY_SET_ID },
    include: { overlays: { orderBy: { position: 'asc' } } },
  });
  if (!set) return { seeded: false, unservable: null, set: null, overlays: [] };

  let unservable: string | null = null;
  try {
    toVoiceOverlays(set, set.overlays);
  } catch (err) {
    unservable = describeUnservable(err);
  }
  // A set whose JSON fails its schema cannot be shown as fields either. The
  // page reports it and offers the import, which rewrites the set whole.
  let setRow: OverlaySetAdminRow | null = null;
  try {
    setRow = toSetAdminRow(set);
  } catch (err) {
    unservable ??= describeUnservable(err);
  }
  return { seeded: true, unservable, set: setRow, overlays: set.overlays.map(toOverlayAdminRow) };
}

/** Every revision of the set's framing, newest first. */
export async function listOverlaySetHistory(): Promise<
  RevisionEntry<OverlaySetWords & { status: VoiceContentStatus }>[]
> {
  const set = await findOverlaySet(prisma);
  // Not seeded: no set, so no history, as before the set had a generated id.
  if (!set) return [];
  const revisions = await prisma.appVoiceOverlaySetRevision.findMany({
    where: { setId: set.id },
    orderBy: { revision: 'desc' },
  });
  return toHistory(revisions, (row) => ({ ...setWordsOf(row), status: statusOf(row.status) }));
}

/** Every revision of one overlay, newest first. */
export async function listOverlayHistory(
  situation: string
): Promise<RevisionEntry<OverlayWords & { status: VoiceContentStatus }>[]> {
  const overlay = await prisma.appVoiceOverlay.findFirst({
    where: { situation },
    select: { id: true },
  });
  if (!overlay) throw new NotFoundError(`There is no overlay for the situation "${situation}".`);
  const revisions = await prisma.appVoiceOverlayRevision.findMany({
    where: { overlayId: overlay.id },
    orderBy: { revision: 'desc' },
  });
  return toHistory(revisions, (row) => ({ ...overlayWordsOf(row), status: statusOf(row.status) }));
}

// ─── The set's framing ──────────────────────────────────────────────────────

async function writeSet(
  toNext: (before: OverlaySetWords) => OverlaySetWords,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  return executeTransaction(async (tx) => {
    const row = await tx.appVoiceOverlaySet.findFirst({ where: { slug: VOICE_OVERLAY_SET_ID } });
    if (!row) throw notSeeded();
    if (row.revision !== revisionRead)
      throw revisionMoved('The overlay set', row.revision, revisionRead);

    const before = setWordsOf(row);
    const next = withStoredLeanings(setWordsOf(toNext(before)), before);
    const changed = changedFieldsOf(before, next, SET_WORD_FIELDS);
    if (changed.length === 0)
      return { changed, changes: {}, revision: row.revision, status: statusOf(row.status) };

    const revision = row.revision + 1;
    const { count } = await tx.appVoiceOverlaySet.updateMany({
      where: { id: row.id, revision: revisionRead },
      data: { ...next, status: 'draft', signedOffAt: null, revision },
    });
    if (count === 0) throw revisionMoved('The overlay set', revision, revisionRead);
    await tx.appVoiceOverlaySetRevision.create({
      data: {
        setSlug: row.slug,
        setId: row.id,
        revision,
        ...next,
        status: 'draft',
        changedFields: row.status === 'draft' ? changed : [...changed, 'status'],
        origin: 'admin',
        editorId,
      },
    });
    return { changed, changes: toChanges(before, next, changed), revision, status: 'draft' };
  });
}

/** Save the two blocks that belong to no one situation. Back to `draft` if anything changed. */
export function updateOverlaySet(
  edit: OverlaySetEdit,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  return writeSet((before) => ({ ...before, ...edit }), revisionRead, editorId);
}

/**
 * Save the leaning bounds (f-leanings t-138): a new revision of the set, back
 * to `draft` if anything changed, as any other change to it is. Bounds are
 * part of authoring her voice (§7.3), so they are signed off with the rest.
 *
 * Nobody's stored leaning is touched. The leanings store clamps a stored stop
 * to these bounds when it reads it, so tightening a dial and loosening it again
 * gives a person back what they chose.
 */
export function updateLeaningBounds(
  leanings: LeaningBounds,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  return writeSet((before) => ({ ...before, leanings }), revisionRead, editorId);
}

/** Put the set's framing back to an earlier revision, as a new one. It returns to `draft`. */
export async function restoreOverlaySetRevision(
  revision: number,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  const set = await findOverlaySet(prisma);
  const past = set
    ? await prisma.appVoiceOverlaySetRevision.findUnique({
        where: { setId_revision: { setId: set.id, revision } },
      })
    : null;
  if (!past) throw new NotFoundError(`The overlay set has no revision ${revision}.`);
  return writeSet(() => setWordsOf(past), revisionRead, editorId);
}

/** Sign the set's framing off, at the revision the admin read. */
export async function signOffOverlaySet(
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  return executeTransaction(async (tx) => {
    const row = await tx.appVoiceOverlaySet.findFirst({ where: { slug: VOICE_OVERLAY_SET_ID } });
    if (!row) throw notSeeded();
    if (row.revision !== revisionRead)
      throw revisionMoved('The overlay set', row.revision, revisionRead);
    if (row.status === 'signed_off')
      return { changed: [], changes: NO_CHANGES, revision: row.revision, status: 'signed_off' };

    const stored = setWordsOf(row);
    const words = withStoredLeanings(stored, stored);
    const revision = row.revision + 1;
    const { count } = await tx.appVoiceOverlaySet.updateMany({
      where: { id: row.id, revision: revisionRead },
      data: { status: 'signed_off', signedOffAt: new Date(), revision },
    });
    if (count === 0) throw revisionMoved('The overlay set', revision, revisionRead);
    await tx.appVoiceOverlaySetRevision.create({
      data: {
        setSlug: row.slug,
        setId: row.id,
        revision,
        ...words,
        status: 'signed_off',
        changedFields: ['status'],
        origin: 'admin',
        editorId,
      },
    });
    return {
      changed: ['status'],
      changes: { status: { from: 'draft', to: 'signed_off' } },
      revision,
      status: 'signed_off',
    };
  });
}

// ─── One overlay ────────────────────────────────────────────────────────────

async function requireOverlay(tx: Tx, situation: string, revisionRead: number) {
  const row = await tx.appVoiceOverlay.findFirst({ where: { situation } });
  if (!row) throw new NotFoundError(`There is no overlay for the situation "${situation}".`);
  if (row.revision !== revisionRead)
    throw revisionMoved(`The "${row.label}" overlay`, row.revision, revisionRead);
  return row;
}

async function writeOverlay(
  situation: string,
  toNext: (before: OverlayWords) => OverlayWords,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  return executeTransaction(async (tx) => {
    const row = await requireOverlay(tx, situation, revisionRead);
    const before = overlayWordsOf(row);
    const next = toNext(before);
    const changed = changedFieldsOf(before, next, OVERLAY_WORD_FIELDS);
    if (changed.length === 0)
      return { changed, changes: {}, revision: row.revision, status: statusOf(row.status) };

    const revision = row.revision + 1;
    const { count } = await tx.appVoiceOverlay.updateMany({
      where: { id: row.id, revision: revisionRead },
      data: { ...next, status: 'draft', signedOffAt: null, revision },
    });
    if (count === 0) throw revisionMoved(`The "${row.label}" overlay`, revision, revisionRead);
    await tx.appVoiceOverlayRevision.create({
      data: {
        situation,
        overlayId: row.id,
        revision,
        ...next,
        status: 'draft',
        changedFields: row.status === 'draft' ? changed : [...changed, 'status'],
        origin: 'admin',
        editorId,
      },
    });
    return { changed, changes: toChanges(before, next, changed), revision, status: 'draft' };
  });
}

function wordsFromEdit(edit: OverlayEdit, position: number): OverlayWords {
  return {
    position,
    label: edit.label,
    reviewerNote: edit.when,
    heading: edit.heading,
    lines: [...edit.lines],
    exemplarQuery: edit.exemplarQuery,
  };
}

/** Save one overlay's words. Its key and place stay. Back to `draft` if anything changed. */
export function updateOverlay(
  situation: string,
  edit: OverlayEdit,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  return writeOverlay(
    situation,
    (before) => wordsFromEdit(edit, before.position),
    revisionRead,
    editorId
  );
}

/** Put one overlay's words back to an earlier revision. Its place stays: moving is an import. */
export async function restoreOverlayRevision(
  situation: string,
  revision: number,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  const overlay = await prisma.appVoiceOverlay.findFirst({
    where: { situation },
    select: { id: true },
  });
  const past = overlay
    ? await prisma.appVoiceOverlayRevision.findUnique({
        where: { overlayId_revision: { overlayId: overlay.id, revision } },
      })
    : null;
  if (!past) throw new NotFoundError(`The "${situation}" overlay has no revision ${revision}.`);
  return writeOverlay(
    situation,
    (before) => ({ ...overlayWordsOf(past), position: before.position }),
    revisionRead,
    editorId
  );
}

/** Sign one overlay off, at the revision the admin read. */
export async function signOffOverlay(
  situation: string,
  revisionRead: number,
  editorId: string
): Promise<VoiceWriteResult> {
  return executeTransaction(async (tx) => {
    const row = await requireOverlay(tx, situation, revisionRead);
    if (row.status === 'signed_off')
      return { changed: [], changes: NO_CHANGES, revision: row.revision, status: 'signed_off' };

    const revision = row.revision + 1;
    const { count } = await tx.appVoiceOverlay.updateMany({
      where: { id: row.id, revision: revisionRead },
      data: { status: 'signed_off', signedOffAt: new Date(), revision },
    });
    if (count === 0) throw revisionMoved(`The "${row.label}" overlay`, revision, revisionRead);
    await tx.appVoiceOverlayRevision.create({
      data: {
        situation,
        overlayId: row.id,
        revision,
        ...overlayWordsOf(row),
        status: 'signed_off',
        changedFields: ['status'],
        origin: 'admin',
        editorId,
      },
    });
    return {
      changed: ['status'],
      changes: { status: { from: 'draft', to: 'signed_off' } },
      revision,
      status: 'signed_off',
    };
  });
}

/** Add a situation at the end of the order, as a draft. 409 when the key is taken. */
export async function createOverlay(
  create: OverlayCreate,
  editorId: string
): Promise<{ situation: string; position: number }> {
  const { situation, ...edit } = create;
  try {
    return await executeTransaction(async (tx) => {
      const set = await findOverlaySet(tx);
      if (!set) throw notSeeded();
      const taken = await tx.appVoiceOverlay.findFirst({
        where: { situation },
        select: { situation: true },
      });
      if (taken) throw situationTaken(situation);

      const last = await tx.appVoiceOverlay.findFirst({
        where: { setId: set.id },
        orderBy: { position: 'desc' },
        select: { position: true },
      });
      const words = wordsFromEdit(edit, (last?.position ?? 0) + 1);
      const created = await tx.appVoiceOverlay.create({
        data: {
          situation,
          setSlug: set.slug,
          setId: set.id,
          ...words,
          status: 'draft',
          revision: 1,
        },
        select: { id: true },
      });
      await tx.appVoiceOverlayRevision.create({
        data: {
          situation,
          overlayId: created.id,
          revision: 1,
          ...words,
          status: 'draft',
          changedFields: [...VOICE_OVERLAY_SNAPSHOT_FIELDS],
          origin: 'admin',
          editorId,
        },
      });
      return { situation, position: words.position };
    });
  } catch (err) {
    // Added between the check above and the insert.
    if (isRecord(err) && err.code === 'P2002') throw situationTaken(situation);
    throw err;
  }
}

function situationTaken(situation: string): ConflictError {
  return new ConflictError(
    `There is already an overlay for "${situation}". Edit that one instead.`,
    { reason: 'exists' }
  );
}

/**
 * Close the gaps in the order, parking the rows that move first because
 * `(setId, position)` is unique, and record each move as a revision that keeps
 * the overlay's sign-off.
 */
async function renumber(tx: Tx, setId: string, editorId: string): Promise<number> {
  const rows = await tx.appVoiceOverlay.findMany({
    where: { setId },
    orderBy: { position: 'asc' },
  });
  const moving = rows
    .map((row, index) => ({ row, position: index + 1 }))
    .filter(({ row, position }) => row.position !== position);
  for (const [index, { row }] of moving.entries()) {
    await tx.appVoiceOverlay.update({
      where: { id: row.id },
      data: { position: parkingPosition(index) },
    });
  }
  for (const { row, position } of moving) {
    const revision = row.revision + 1;
    await tx.appVoiceOverlay.update({
      where: { id: row.id },
      data: { position, revision },
    });
    await tx.appVoiceOverlayRevision.create({
      data: {
        situation: row.situation,
        overlayId: row.id,
        revision,
        ...overlayWordsOf({ ...row, position }),
        status: statusOf(row.status),
        changedFields: ['position'],
        origin: 'admin',
        editorId,
      },
    });
  }
  return moving.length;
}

/**
 * Remove one situation and close the gap. Returns what was removed and the
 * contexts that selected it, for the audit entry, since the row and its
 * history go with it.
 */
export async function deleteOverlay(
  situation: string,
  revisionRead: number,
  editorId: string
): Promise<{ removed: OverlayWords; selectedBy: string[]; renumbered: number }> {
  return executeTransaction(async (tx) => {
    const row = await requireOverlay(tx, situation, revisionRead);
    const remaining = await tx.appVoiceOverlay.count({ where: { setId: row.setId } });
    if (remaining <= 1) {
      throw new ConflictError(
        'The set must keep at least one overlay; the file format cannot hold a set with none.',
        { reason: 'last_overlay' }
      );
    }
    await tx.appVoiceOverlay.delete({ where: { id: row.id } });
    const renumbered = await renumber(tx, row.setId, editorId);
    return { removed: overlayWordsOf(row), selectedBy: overlaySelectors(situation), renumbered };
  });
}

// ─── Export ─────────────────────────────────────────────────────────────────

export function overlaysExportFilename(now: Date): string {
  return `lelanea-voice-overlays-${now.toISOString().slice(0, 10)}.json`;
}

/**
 * The set as the seed's file, from the rows. Only what is stored: the file's
 * working notes (`textFormat`, `sourceFiles`, `notes`, `reviewNotes`) are left
 * out rather than invented. Parsed with the seed's schema before it is handed
 * out, so an export is always a file the import and the seed will take.
 */
export async function exportOverlaysFile(): Promise<VoiceOverlaysFile> {
  const set = await prisma.appVoiceOverlaySet.findFirst({
    where: { slug: VOICE_OVERLAY_SET_ID },
    include: { overlays: { orderBy: { position: 'asc' } } },
  });
  if (!set) {
    throw new ConflictError(
      'There is nothing to export: the voice overlays have not been seeded.',
      {
        reason: 'nothing_to_export',
      }
    );
  }
  let words: OverlaySetWords;
  try {
    words = setWordsOf(set);
  } catch (err) {
    throw new ConflictError(
      `The stored overlay set cannot be written as a file: ${describeUnservable(err)}`,
      { reason: 'unexportable' }
    );
  }
  const file = {
    fingerprint: {
      id: set.slug,
      title: words.title,
      layer: 'overlays',
      version: words.version,
      locale: words.locale,
      provenance: words.provenance,
    },
    overlays: set.overlays.map((row) => ({
      situation: row.situation,
      label: row.label,
      when: row.reviewerNote,
      heading: row.heading,
      lines: [...row.lines],
      exemplarQuery: row.exemplarQuery,
    })),
    exemplars: words.exemplars,
    coreOnly: words.coreOnly,
    ...(words.leanings ? { leanings: words.leanings } : {}),
  };
  const parsed = voiceOverlaysFileSchema.safeParse(file);
  if (!parsed.success) {
    throw new ConflictError(
      `The stored overlays cannot be written as a file: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.')} — ${issue.message}`)
        .join('; ')}.`,
      { reason: 'unexportable' }
    );
  }
  return parsed.data;
}

// ─── Import ─────────────────────────────────────────────────────────────────

interface StoredOverlays {
  set: AppVoiceOverlaySet | null;
  overlays: readonly AppVoiceOverlay[];
}

interface OverlaysImport {
  plan: ContentImportPlan;
  setChanged: (keyof OverlaySetWords)[];
  setAfter: OverlaySetWords | null;
  overlays: KeyedPlan<OverlayWords>;
}

/** Whether a change touches what a model reads, rather than only the order. */
function wordsChanged(changedFields: readonly string[]): boolean {
  return changedFields.some((field) => field !== 'position');
}

/**
 * What an overlays file would do. Pure.
 *
 * The file's order is the new order. A stored situation the file leaves out is
 * kept, after the file's own, unless `removeAbsent` asks for it to be deleted.
 */
export function planOverlaysImport(
  file: VoiceOverlaysFile,
  stored: StoredOverlays,
  removeAbsent: boolean
): OverlaysImport {
  const refusals: string[] = [];
  if (!stored.set) {
    refusals.push('The voice overlays have not been seeded, so there is nothing to import into.');
  } else if (file.fingerprint.id !== stored.set.slug) {
    refusals.push(
      `This file is for the set "${file.fingerprint.id}", and this database holds "${stored.set.slug}".`
    );
  }

  const setAfter: OverlaySetWords = {
    title: file.fingerprint.title,
    version: file.fingerprint.version,
    locale: file.fingerprint.locale,
    provenance: { ...file.fingerprint.provenance },
    exemplars: { ...file.exemplars, lines: [...file.exemplars.lines] },
    coreOnly: { ...file.coreOnly, lines: [...file.coreOnly.lines] },
    // A file without bounds keeps the stored ones (below), rather than
    // reading the absence as "lock every dial".
    leanings: file.leanings ?? null,
  };
  let setChanged: (keyof OverlaySetWords)[] = [];
  if (stored.set) {
    try {
      const before = setWordsOf(stored.set);
      setAfter.leanings ??= before.leanings;
      setChanged = changedFieldsOf(before, setAfter, SET_WORD_FIELDS);
    } catch {
      // A stored set that fails its schema is replaced whole.
      setChanged = [...SET_WORD_FIELDS];
      if (!setAfter.leanings) {
        refusals.push(
          'This file carries no leaning bounds, and the stored ones can’t be read. Add a `leanings` block and import again.'
        );
      }
    }
  }

  const inFile = new Set(file.overlays.map((overlay) => overlay.situation));
  const kept = removeAbsent ? [] : stored.overlays.filter((row) => !inFile.has(row.situation));
  const incoming = [
    ...file.overlays.map((overlay, index) => ({
      key: overlay.situation,
      value: {
        position: index + 1,
        label: overlay.label,
        reviewerNote: overlay.when,
        heading: overlay.heading,
        lines: [...overlay.lines],
        exemplarQuery: overlay.exemplarQuery,
      },
    })),
    // Kept ones follow the file's, in their stored order, so the order stays
    // contiguous and no two rows are left claiming one place.
    ...kept.map((row, index) => ({
      key: row.situation,
      value: overlayWordsOf({ ...row, position: file.overlays.length + index + 1 }),
    })),
  ];

  const overlays = planKeyedImport<OverlayWords, OverlayWords>({
    incoming,
    stored: stored.overlays.map((row) => ({
      key: row.situation,
      fields: overlayWordsOf(row),
      revision: row.revision,
    })),
    diff: (before, after) => changedFieldsOf(before, after, OVERLAY_WORD_FIELDS),
    allFields: VOICE_OVERLAY_SNAPSHOT_FIELDS,
    toCreate: (value) => value,
    toUpdate: (_before, value) => value,
    onAbsent: removeAbsent ? () => null : 'keep',
  });

  const section: ImportPlanSection = {
    ...toPlanSection('overlay', 'Overlays', overlays, 'delete'),
    kept: kept.map((row) => row.situation),
  };
  const sections: ImportPlanSection[] = [section];
  if (setChanged.length > 0 && stored.set) {
    sections.unshift({
      entity: 'set',
      label: 'The set’s framing',
      creates: [],
      updates: [{ key: stored.set.slug, changedFields: setChanged }],
      removals: [],
      removalKind: 'delete',
      unchanged: [],
      skippedRetired: [],
    });
  }

  return {
    plan: {
      collection: 'voice overlays',
      sections,
      refusals,
      writesNothing: sectionsWriteNothing(sections),
    },
    setChanged,
    setAfter: stored.set ? setAfter : null,
    overlays,
  };
}

async function readStored(client: Pick<typeof prisma, 'appVoiceOverlaySet' | 'appVoiceOverlay'>) {
  const set = await client.appVoiceOverlaySet.findFirst({ where: { slug: VOICE_OVERLAY_SET_ID } });
  // The overlays are the set's children, so they are read by its generated id.
  const overlays = set
    ? await client.appVoiceOverlay.findMany({
        where: { setId: set.id },
        orderBy: { position: 'asc' },
      })
    : [];
  return { set, overlays };
}

/** Parse the file with the seed's schema, naming every problem. */
export function parseOverlaysFile(raw: unknown): VoiceOverlaysFile {
  return parseContentFile(voiceOverlaysFileSchema, raw, 'voice overlays');
}

export async function previewOverlaysImport(
  raw: unknown,
  removeAbsent: boolean
): Promise<ContentImportPlan> {
  return planOverlaysImport(parseOverlaysFile(raw), await readStored(prisma), removeAbsent).plan;
}

/**
 * Plan a voice overlays file against the rows as they stand in `tx` and, unless the
 * plan carries refusals or changes nothing, write it. Returns the plan either
 * way: the single-file apply throws on a refusal, and the content bundle
 * (t-197) collects every section's refusals before it decides.
 */
export async function writeOverlaysImport(
  tx: Tx,
  file: VoiceOverlaysFile,
  removeAbsent: boolean,
  editorId: string
): Promise<ContentImportPlan> {
  const stored = await readStored(tx);
  const planned = planOverlaysImport(file, stored, removeAbsent);
  if (planned.plan.refusals.length > 0 || planned.plan.writesNothing) return planned.plan;

  if (planned.setChanged.length > 0 && planned.setAfter && stored.set) {
    const { leanings, ...framing } = planned.setAfter;
    // The planner refuses a file that leaves the set with no bounds.
    if (!leanings) throw new Error('The overlay set would be left with no leaning bounds.');
    const setAfter = { ...framing, leanings };
    const revision = stored.set.revision + 1;
    await tx.appVoiceOverlaySet.update({
      where: { id: stored.set.id },
      data: { ...setAfter, status: 'draft', signedOffAt: null, revision },
    });
    await tx.appVoiceOverlaySetRevision.create({
      data: {
        setSlug: stored.set.slug,
        setId: stored.set.id,
        revision,
        ...setAfter,
        status: 'draft',
        changedFields:
          stored.set.status === 'draft' ? planned.setChanged : [...planned.setChanged, 'status'],
        origin: 'admin',
        editorId,
      },
    });
  }

  // Refused above when the set is missing; this narrows it for the writes.
  const set = stored.set;
  if (!set) throw notSeeded();
  const statusBefore = new Map(stored.overlays.map((row) => [row.situation, row.status]));
  const overlayId = idsBySlug(
    stored.overlays.map((row) => ({ id: row.id, slug: row.situation })),
    'voice overlay'
  );
  for (const change of planned.overlays.removals) {
    await tx.appVoiceOverlay.delete({ where: { id: overlayId(change.key) } });
  }
  const moving = planned.overlays.updates.filter((change) =>
    change.changedFields.includes('position')
  );
  for (const [index, change] of moving.entries()) {
    await tx.appVoiceOverlay.update({
      where: { id: overlayId(change.key) },
      data: { position: parkingPosition(index) },
    });
  }
  for (const change of planned.overlays.creates) {
    const created = await tx.appVoiceOverlay.create({
      data: {
        situation: change.key,
        setSlug: set.slug,
        setId: set.id,
        ...change.after!,
        status: 'draft',
        revision: 1,
      },
      select: { id: true },
    });
    await tx.appVoiceOverlayRevision.create({
      data: {
        situation: change.key,
        overlayId: created.id,
        revision: 1,
        ...change.after!,
        status: 'draft',
        changedFields: change.changedFields,
        origin: 'admin',
        editorId,
      },
    });
  }
  for (const change of planned.overlays.updates) {
    // A move alone keeps the sign-off, as a move in the editor does.
    const before = statusOf(statusBefore.get(change.key) ?? 'draft');
    const status = wordsChanged(change.changedFields) ? 'draft' : before;
    await tx.appVoiceOverlay.update({
      where: { id: overlayId(change.key) },
      data: {
        ...change.after!,
        status,
        ...(status === 'draft' ? { signedOffAt: null } : {}),
        revision: change.revision,
      },
    });
    await tx.appVoiceOverlayRevision.create({
      data: {
        situation: change.key,
        overlayId: overlayId(change.key),
        revision: change.revision,
        ...change.after!,
        status,
        changedFields:
          status === before ? change.changedFields : [...change.changedFields, 'status'],
        origin: 'admin',
        editorId,
      },
    });
  }
  return planned.plan;
}

/**
 * Apply an overlays file. Re-planned in the transaction against the rows as
 * they stand; idempotent. Anything whose words it changes returns to `draft`.
 */
export async function applyOverlaysImport(
  raw: unknown,
  removeAbsent: boolean,
  editorId: string
): Promise<ContentImportPlan> {
  const file = parseOverlaysFile(raw);
  const plan = await executeTransaction(
    (tx) => writeOverlaysImport(tx, file, removeAbsent, editorId),
    { timeout: IMPORT_TX_TIMEOUT_MS }
  );
  if (plan.refusals.length > 0) throw importRefused('voice overlays', plan.refusals);

  return plan;
}
