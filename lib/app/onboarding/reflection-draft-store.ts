/**
 * Reflections someone has not finished, kept as they write (f-introduction
 * t-208). The rules a save follows are in `discovery.ts`; this is the database
 * half, and **the only code that touches `app_discovery_draft`**.
 *
 * **A draft is not an answer.** It moves nothing on, and nothing that speaks to
 * the AI, the notes, the memory index or an admin may read one here:
 * `tests/unit/lib/app/onboarding/reflection-draft-store.test.ts` holds the list
 * of who does.
 *
 * **The words are never logged**, and neither is an error that could quote them.
 *
 * ## Two devices
 *
 * Every save makes a new mark (`savedAs`) and names the marks it may write over.
 * Any other mark in the row means another device has saved since, and the save is
 * refused with what is there now, so the person can choose. One statement checks
 * and writes, so two saves racing cannot both win.
 *
 * ## When the question changes
 *
 * A draft of a question that is no longer asked stays, unread, and is there if
 * the question returns. One whose question stops asking yes or no first keeps its
 * words and loses the choice.
 */

import { getSlotHeads } from '@/lib/framework/data-slots';
import {
  DISCOVERY_BRANCHES,
  readAnswer,
  saysTheSame,
  type DiscoveryAnswer,
  type ReflectionDraft,
  type SaveReflectionDraft,
} from '@/lib/app/onboarding/discovery';
import {
  DISCOVERY_SLOT_PREFIX,
  isDiscoverySlotSlug,
} from '@/lib/app/onboarding/discovery-slot-names';
import type { DiscoveryQuestionToAsk } from '@/lib/app/onboarding/discovery-slots';
import type { DiscoveryState } from '@/lib/app/onboarding/discovery-store';
import { isRemoved } from '@/lib/app/slots/removed';
import { prisma } from '@/lib/db/client';
import { logger } from '@/lib/logging';
import { ownedBy } from '@/lib/privacy/org-sources';
import type { AppDiscoveryDraft } from '@prisma/client';

type DraftQuestion = Pick<DiscoveryQuestionToAsk, 'id' | 'slotSlug' | 'conditionalFollowUp'>;

/** What a save did. `moved`: nothing was written, and this is what is there. */
export type DraftSaveResult =
  | { outcome: 'saved'; savedAt: string }
  | { outcome: 'removed' }
  | { outcome: 'moved'; current: ReflectionDraft | null };

/** What an error may say in a log. Its message can quote the words being written. */
export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

function asDraft(row: AppDiscoveryDraft, question: DraftQuestion): ReflectionDraft {
  const branch = question.conditionalFollowUp
    ? DISCOVERY_BRANCHES.find((option) => option === row.branch)
    : undefined;
  return {
    words: row.words,
    ...(branch && { branch }),
    savedAs: row.savedAs,
    savedAt: row.updatedAt.toISOString(),
  };
}

async function savedAnswer(
  userId: string,
  question: DraftQuestion
): Promise<DiscoveryAnswer | null> {
  const [head] = await getSlotHeads(userId, { slotSlugs: [question.slotSlug] });
  return head && !isRemoved(head) ? readAnswer(head.value, !!question.conditionalFollowUp) : null;
}

/** Keep what is in `userId`'s box for `question`, or remove it when there are no words. */
export async function saveReflectionDraft(
  userId: string,
  question: DraftQuestion,
  {
    words,
    branch,
    savedAs,
    read,
  }: Pick<SaveReflectionDraft, 'words' | 'branch' | 'savedAs' | 'read'>
): Promise<DraftSaveResult> {
  const where = { userId, questionId: question.id };
  const removing = words.trim() === '';
  // Its own mark too: a save sent again because its answer was lost.
  const mayReplace = [savedAs, ...read.filter((mark) => mark !== null)];
  const now = new Date();
  const data = {
    words,
    branch: question.conditionalFollowUp ? (branch ?? null) : null,
    savedAs,
    updatedAt: now,
  };
  const saved: DraftSaveResult = { outcome: 'saved', savedAt: now.toISOString() };

  if (removing) {
    const { count } = await prisma.appDiscoveryDraft.deleteMany({
      where: { ...where, savedAs: { in: mayReplace } },
    });
    if (count > 0) return { outcome: 'removed' };
  } else {
    const { count } = await prisma.appDiscoveryDraft.updateMany({
      where: { ...where, savedAs: { in: mayReplace } },
      data,
    });
    if (count > 0) return saved;
    if (read.includes(null)) {
      const created = await prisma.appDiscoveryDraft.createMany({
        data: [{ ...where, ...data }],
        skipDuplicates: true,
      });
      if (created.count > 0) return saved;
    }
  }

  const row = await prisma.appDiscoveryDraft.findFirst({ where });
  if (!row) return removing ? { outcome: 'removed' } : { outcome: 'moved', current: null };

  // Left behind by an answer that saved and then could not remove it: nothing
  // anyone is still writing, so it is written over rather than defended.
  const current = asDraft(row, question);
  const answer = await savedAnswer(userId, question);
  if (answer && saysTheSame(current, answer)) {
    const leftover = { ...where, savedAs: row.savedAs };
    const { count } = removing
      ? await prisma.appDiscoveryDraft.deleteMany({ where: leftover })
      : await prisma.appDiscoveryDraft.updateMany({ where: leftover, data });
    if (count > 0) return removing ? { outcome: 'removed' } : saved;
  }
  return { outcome: 'moved', current };
}

/**
 * The answer is saved: remove the draft it finished. One saved since on another
 * device is not among `read`, and stays, as a draft of a change to the answer.
 *
 * Not in the answer's own transaction, which Daybreak's `appendSlotValue` opens
 * itself and takes no other. So it comes after, and never throws: the answer is
 * in, and what is left behind says the same and is swept by the next read.
 */
export async function finishReflectionDraft(
  userId: string,
  questionId: string,
  read: SaveReflectionDraft['read']
): Promise<void> {
  try {
    await prisma.appDiscoveryDraft.deleteMany({
      where: { userId, questionId, savedAs: { in: read.filter((mark) => mark !== null) } },
    });
  } catch (error) {
    logger.warn('A finished reflection left its draft behind', {
      userId,
      questionId,
      error: errorName(error),
    });
  }
}

/**
 * `userId`'s unfinished reflections, by question id, for the questions they are
 * asked now. One that says what the saved answer says is finished, whatever left
 * it behind, so it is removed and not returned.
 *
 * Throws when it cannot read. Without them the box is empty, and a save then is
 * refused with what is kept, so no words are lost by carrying on.
 */
export async function getReflectionDrafts(
  userId: string,
  { set, answers }: Pick<DiscoveryState, 'set' | 'answers'>
): Promise<Record<string, ReflectionDraft>> {
  const rows = await prisma.appDiscoveryDraft.findMany({
    where: { userId, questionId: { in: set.questions.map((q) => q.id) } },
  });
  const drafts: Record<string, ReflectionDraft> = {};
  for (const row of rows) {
    const question = set.questions.find((q) => q.id === row.questionId);
    if (!question) continue;
    const draft = asDraft(row, question);
    const answer = answers[question.id];
    if (answer && saysTheSame(draft, answer)) {
      await finishReflectionDraft(userId, question.id, [row.savedAs]);
    } else {
      drafts[question.id] = draft;
    }
  }
  return drafts;
}

/**
 * The person removed an answer in Lelanea's notes: what they had not finished
 * changing it to goes with it. Does nothing for a note that is not an answer.
 */
export async function removeDraftOfAnswer(
  tx: Pick<typeof prisma, 'appDiscoveryDraft'>,
  { userId, slotSlug }: { userId: string; slotSlug: string }
): Promise<void> {
  if (!isDiscoverySlotSlug(slotSlug)) return;
  const questionId = slotSlug.slice(DISCOVERY_SLOT_PREFIX.length);
  await tx.appDiscoveryDraft.deleteMany({ where: { userId, questionId } });
}

/**
 * Every question anyone has begun on, by id and nothing else: an id with a draft
 * is not free for a new question, or the old words would open under it.
 */
export async function questionIdsBegun(client: BegunReader): Promise<string[]> {
  const begun = await client.appDiscoveryDraft.groupBy({ by: ['questionId'] });
  return begun.map((row) => row.questionId);
}

/** The client, or a transaction, `questionIdsBegun` can read with. */
export type BegunReader = Pick<typeof prisma, 'appDiscoveryDraft'>;

/** The Art. 15 collector's read: everything kept, whether or not it is still asked. */
export function findReflectionDraftsForSubject(subject: {
  userId: string;
}): Promise<AppDiscoveryDraft[]> {
  return prisma.appDiscoveryDraft.findMany({
    where: { userId: subject.userId },
    orderBy: { createdAt: 'asc' },
  });
}

/** The org export's read: who is writing on what, never the words or the choice. */
export function listReflectionDraftsForOrg(
  orgId: string
): Promise<Omit<AppDiscoveryDraft, 'words' | 'branch' | 'savedAs'>[]> {
  return prisma.appDiscoveryDraft.findMany({
    where: ownedBy(orgId),
    omit: { words: true, branch: true, savedAs: true },
    orderBy: { createdAt: 'asc' },
  });
}
