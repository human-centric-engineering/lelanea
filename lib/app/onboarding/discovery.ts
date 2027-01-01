/**
 * Where a person is in the discovery questions, and how an answer is written
 * (f-onboarding t-104). **Pure**: no database, safe in a client bundle. The
 * reads and writes are in `discovery-store.ts`.
 *
 * ## An answer is the slot value, and nothing else holds it
 *
 * Each answer is the head value of that question's slot (`discovery_<id>`,
 * t-101), appended through Daybreak's `appendSlotValue`. A revision appends a
 * version, never overwrites. So "which questions has this person answered?"
 * is read from the slot heads, not from a list of ours that could disagree.
 *
 * ## A skip is a beat on the onboarding node
 *
 * A skipped question has no value: it stays unanswered, never blank. The skip
 * itself is recorded where the first run records its beats, the onboarding
 * node's `progress`, one flat key per question (`discovery_skipped_at:<id>`),
 * because `recordNodeProgress` merges shallowly. So is the first sitting:
 * `discovery_started_at`, recorded once, at the person's first answer, skip
 * or leave.
 *
 * ## Where the person resumes
 *
 * At the first question in the **current** set that is neither answered nor
 * skipped (owner ruling, 30 Sept 2026). Skipped questions wait at the end, in
 * Onboarding's own area, where they are offered again. Computed from server
 * state every time, so a reload, a week away, or a change to the Core Set
 * switch all land on the right question: the set is read fresh, and the
 * answers and skips are keyed on question ids that never change.
 *
 * ## The two questions that branch
 *
 * A question with a `conditionalFollowUp` asks yes or no first, then the
 * follow-up for that answer. The value is written as `Yes. <words>` or
 * `No. <words>`, so it reads whole to her and to the person, beside the
 * question, without the branch held anywhere else. {@link readAnswer} parses it
 * back to prefill a revision.
 */

import { z } from 'zod';

/** The longest answer accepted, in characters. Long-form, but bounded. */
export const MAX_ANSWER_LENGTH = 10_000;

/** A question id as the route accepts it; membership of the set is checked after. */
const questionIdSchema = z.string().trim().min(1).max(64);

export const DISCOVERY_BRANCHES = ['yes', 'no'] as const;
export type DiscoveryBranch = (typeof DISCOVERY_BRANCHES)[number];

/** How a branch opens the stored value. */
export const BRANCH_LABEL: Record<DiscoveryBranch, string> = { yes: 'Yes', no: 'No' };

// ============================================================================
// Unfinished reflections (t-208)
// ============================================================================

/**
 * A mark names one save of an unfinished reflection. The browser makes it, so
 * a save sent while another is still on its way can name that one too, and a
 * save whose answer was lost is recognised when it is sent again.
 */
const draftMarkSchema = z.string().min(8).max(64);

/** The most marks a save may name, and so the most the browser keeps. */
export const MAX_DRAFT_MARKS = 20;

/**
 * The saves the writer may be writing over: any one of these, and `null` for
 * "nothing kept yet". Anything else there now was written elsewhere.
 */
const draftReadSchema = z.array(draftMarkSchema.nullable()).min(1).max(MAX_DRAFT_MARKS);

/** What the client puts to `/discovery/draft`. No words removes the draft. */
export const saveReflectionDraftSchema = z.strictObject({
  /** Whose page this is: refused when someone else is signed in by now. */
  userId: z.string().min(1).max(64),
  questionId: questionIdSchema,
  words: z.string().max(MAX_ANSWER_LENGTH, `Up to ${MAX_ANSWER_LENGTH} characters can be kept.`),
  branch: z.enum(DISCOVERY_BRANCHES).optional(),
  savedAs: draftMarkSchema,
  read: draftReadSchema,
});
export type SaveReflectionDraft = z.infer<typeof saveReflectionDraftSchema>;

/** One unfinished reflection as it is kept. */
export const reflectionDraftSchema = z.object({
  words: z.string(),
  branch: z.enum(DISCOVERY_BRANCHES).optional(),
  savedAs: z.string(),
  /** When, on the server's clock. ISO 8601. */
  savedAt: z.string(),
});
export type ReflectionDraft = z.infer<typeof reflectionDraftSchema>;

/** Whether two reflections say the same. An answer is stored trimmed. */
export function saysTheSame(a: DiscoveryAnswer, b: DiscoveryAnswer): boolean {
  return a.words.trim() === b.words.trim() && a.branch === b.branch;
}

/** What the client posts. */
export const discoveryActionSchema = z.discriminatedUnion(
  'action',
  [
    z.strictObject({
      action: z.literal('answer'),
      questionId: questionIdSchema,
      answer: z
        .string()
        .trim()
        .min(1, 'An answer cannot be empty. To leave a question for now, skip it.')
        .max(MAX_ANSWER_LENGTH, `An answer can be up to ${MAX_ANSWER_LENGTH} characters.`),
      branch: z.enum(DISCOVERY_BRANCHES).optional(),
      /** Whose page this is, as for a draft. */
      userId: z.string().min(1).max(64).optional(),
      /** The unfinished saves this answer finishes. */
      read: draftReadSchema.optional(),
    }),
    z.strictObject({ action: z.literal('skip'), questionId: questionIdSchema }),
    z.strictObject({ action: z.literal('leave') }),
  ],
  { error: 'action is "answer", "skip" or "leave"' }
);
export type DiscoveryAction = z.infer<typeof discoveryActionSchema>;

// ============================================================================
// The ledger keys
// ============================================================================

export const DISCOVERY_STARTED_KEY = 'discovery_started_at';
const SKIPPED_KEY_PREFIX = 'discovery_skipped_at:';

export function skippedKeyFor(questionId: string): string {
  return `${SKIPPED_KEY_PREFIX}${questionId}`;
}

/** What the onboarding node's `progress` says about the questions. */
export interface DiscoveryLedger {
  started: boolean;
  skipped: string[];
}

export const NOTHING_SKIPPED: DiscoveryLedger = { started: false, skipped: [] };

/**
 * The discovery keys in a node's `progress` payload, which the first run's
 * beats share. A key counts when present and not `null` (`recordNodeProgress`
 * stores `null` as "recorded, and empty").
 */
export function discoveryLedgerFrom(progress: unknown): DiscoveryLedger {
  if (progress === null || typeof progress !== 'object' || Array.isArray(progress)) {
    return NOTHING_SKIPPED;
  }
  const skipped: string[] = [];
  let started = false;
  for (const [key, value] of Object.entries(progress)) {
    if (value === null || value === undefined) continue;
    if (key === DISCOVERY_STARTED_KEY) started = true;
    else if (key.startsWith(SKIPPED_KEY_PREFIX)) skipped.push(key.slice(SKIPPED_KEY_PREFIX.length));
  }
  return { started, skipped };
}

// ============================================================================
// Answers
// ============================================================================

/** One answer as the surface edits it. `branch` only on a question that branches. */
export interface DiscoveryAnswer {
  words: string;
  branch?: DiscoveryBranch;
}

/** The slot value an answer is written as. */
export function answerValue(answer: DiscoveryAnswer): string {
  return answer.branch ? `${BRANCH_LABEL[answer.branch]}. ${answer.words}` : answer.words;
}

/**
 * A stored value read back as an answer. On a question that branches, a value
 * opening `Yes. ` or `No. ` gives the branch back; one that does not (the
 * follow-up was added after it was written) is all words, with no branch.
 */
export function readAnswer(value: string, branches: boolean): DiscoveryAnswer {
  if (branches) {
    for (const branch of DISCOVERY_BRANCHES) {
      const opening = `${BRANCH_LABEL[branch]}. `;
      if (value.startsWith(opening)) return { words: value.slice(opening.length), branch };
    }
  }
  return { words: value };
}

/** How many words `text` holds, for the count under the answer. */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

// ============================================================================
// Position
// ============================================================================

/** The minimum of a question the position needs. */
export interface PositionQuestion {
  id: string;
}

/** Where a person is in the current set. */
export interface DiscoveryPosition {
  /** The first question neither answered nor skipped; `null` when every one is behind them. */
  next: string | null;
  /** Skipped and still unanswered, in set order. Offered again at the end. */
  skipped: string[];
  /** Every question in the set is answered or skipped. */
  finished: boolean;
}

/**
 * The person's place in `questions`, the current set in order. Answers and
 * skips outside the set (a question the Core Set now leaves out, or one
 * removed) are ignored, not counted. A skipped question later answered is
 * answered.
 */
export function discoveryPosition(
  questions: readonly PositionQuestion[],
  answered: ReadonlySet<string>,
  skipped: ReadonlySet<string>
): DiscoveryPosition {
  const next = questions.find((q) => !answered.has(q.id) && !skipped.has(q.id))?.id ?? null;
  return {
    next,
    skipped: questions.filter((q) => skipped.has(q.id) && !answered.has(q.id)).map((q) => q.id),
    finished: next === null,
  };
}

/**
 * Where `questionId` stands in `questions`, the current set in order: its place
 * from 1, how many there are, and the question before it. A place in the set and
 * nothing else: not how many are answered. `null` for one not in the set.
 *
 * The place is not the question's number, which is the whole set's own and keeps
 * its gaps when only the Core Set is asked.
 */
export function placeInSet(
  questions: readonly PositionQuestion[],
  questionId: string
): { place: number; of: number; previous: string | null } | null {
  const index = questions.findIndex((q) => q.id === questionId);
  if (index === -1) return null;
  return {
    place: index + 1,
    of: questions.length,
    previous: questions[index - 1]?.id ?? null,
  };
}

/** The minimum of a set `asksIn` needs. */
export interface AskingSet {
  moduleSlug: string;
  questions: readonly unknown[];
}

/**
 * Whether `set` asks any questions in the area of the module `slug`. Lives
 * here rather than on the module page: the page sits in a route group the
 * framework boundary check reads as core, where the set's field names are
 * framework vocabulary. A workaround: daybreak#285 asks for a leaf seam in
 * that check, and on the sync that lands it this can go back inline.
 */
export function asksIn(set: AskingSet, slug: string): boolean {
  return set.moduleSlug === slug && set.questions.length > 0;
}
