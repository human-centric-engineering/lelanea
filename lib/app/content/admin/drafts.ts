/**
 * The draft row behind the page editor and the document editor (f-page-editor
 * t-200, t-201): one per item, shared by every admin.
 *
 * Every write names the draft it read by `id` and `version`, so two admins
 * cannot overwrite each other. Both, because an item's next draft starts at
 * version 1 again. A draft that says what is already published is deleted, so
 * "has a draft" always means "has changes".
 */

import { ConflictError } from '@/lib/api/errors';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/client';
import type { Tx } from '@/lib/app/content/admin/shared';

export const PAGE_DRAFT = 'page';
export const DOCUMENT_DRAFT = 'document';

/** What a draft is of. `name` is what a refusal calls it. */
export interface DraftItem {
  kind: typeof PAGE_DRAFT | typeof DOCUMENT_DRAFT;
  id: string;
  name: string;
}

/** The one draft a request read. */
export interface DraftRef {
  id: string;
  version: number;
}

/** A draft as an editor reads it. */
export interface Draft<W> extends DraftRef {
  words: W;
  updatedAt: Date;
  editorEmail: string | null;
  /** The published words have changed since this draft was started. */
  behind: boolean;
}

interface DraftRow extends DraftRef {
  itemSlug: string;
  body: unknown;
  baseRevision: number;
  editorId: string | null;
  updatedAt: Date;
}

export function draftMoved(item: DraftItem): ConflictError {
  return new ConflictError(
    `The draft of ${item.name} has changed since you opened it, in another tab or by someone else, so nothing was saved. ` +
      'Copy anything you want to keep, reload to see the latest words, and make your change again.',
    { reason: 'draft_moved' }
  );
}

export function storedDraft(
  client: Tx | typeof prisma,
  { kind, id }: Pick<DraftItem, 'kind' | 'id'>
): Promise<DraftRow | null> {
  return client.appContentDraft.findFirst({ where: { kind, itemSlug: id } });
}

/** The draft that was read, or a refusal because it has moved. */
export async function requireDraft(tx: Tx, item: DraftItem, read: DraftRef): Promise<DraftRow> {
  const draft = await storedDraft(tx, item);
  if (!draft || draft.id !== read.id || draft.version !== read.version) throw draftMoved(item);
  return draft;
}

/**
 * The refusal for restoring words that are already published. Writing them
 * would delete the draft, and whatever anyone had in it. A draft that has moved
 * is still said first, as for every other write.
 */
export async function nothingToRestore(
  tx: Tx,
  item: DraftItem,
  read: DraftRef | null,
  revision: number
): Promise<ConflictError> {
  if (read !== null) await requireDraft(tx, item, read);
  else if (await storedDraft(tx, item)) return draftMoved(item);
  return new ConflictError(
    `Version ${revision} of ${item.name} says the same as what is published now, so there is nothing to restore.` +
      (read === null ? '' : ' Your draft is as it was.'),
    { reason: 'nothing_to_restore' }
  );
}

/** Delete the draft that was read, or refuse because it has moved. */
export async function deleteDraft(tx: Tx, item: DraftItem, read: DraftRef): Promise<void> {
  const { count } = await tx.appContentDraft.deleteMany({
    where: { kind: item.kind, itemSlug: item.id, id: read.id, version: read.version },
  });
  if (count !== 1) throw draftMoved(item);
}

/** Keep `body` as the item's draft, or delete the draft when it changes nothing. */
export async function writeDraft(
  tx: Tx,
  item: DraftItem,
  next: {
    body: Prisma.InputJsonObject;
    /** `body` says what is published. */
    unchanged: boolean;
    baseRevision: number;
    read: DraftRef | null;
    editorId: string;
  }
): Promise<void> {
  const { body, unchanged, baseRevision, read, editorId } = next;
  if (unchanged) {
    if (read !== null) await deleteDraft(tx, item, read);
    else if (await storedDraft(tx, item)) throw draftMoved(item);
    return;
  }
  if (read === null) {
    // `skipDuplicates`, so losing a race to create is a refusal and not a 500.
    const { count } = await tx.appContentDraft.createMany({
      data: [{ kind: item.kind, itemSlug: item.id, body, baseRevision, editorId }],
      skipDuplicates: true,
    });
    if (count !== 1) throw draftMoved(item);
    return;
  }
  const { count } = await tx.appContentDraft.updateMany({
    where: { kind: item.kind, itemSlug: item.id, id: read.id, version: read.version },
    data: { body, version: read.version + 1, editorId },
  });
  if (count !== 1) throw draftMoved(item);
}
