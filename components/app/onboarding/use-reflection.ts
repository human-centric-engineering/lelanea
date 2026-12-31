'use client';

/**
 * Reflections while they are being written, and keeping them unfinished on the
 * server (f-introduction t-207, t-208).
 *
 * ## One place holds the words
 *
 * What is in each box is held here, outside React, by person and question. Going
 * back or skipping takes the box away, and a save still has to happen; a Back
 * navigation can bring older server props, and must not bring older words. The
 * server's copy fills a box the first time it is opened, and after that only
 * when it is newer and nothing here is waiting to be saved. Only the browser
 * holds any: the server's render works from its props.
 *
 * Every entry is one person's. A page left open while someone else signs in
 * still names its own person on every save, and the server refuses it.
 *
 * ## When it saves
 *
 * A moment after typing stops, never closer together than `SAVE_GAP_MS`, and
 * without waiting for a pause longer than `LONGEST_WAIT_MS`. At most 15 a minute,
 * so slow, steady writing never meets the limit of 100 it shares with the rest of
 * the app. Closing or hiding the page sends what is left at once, in a request
 * the browser finishes after the page has gone.
 *
 * ## What a save names
 *
 * Each makes its own mark and names every mark it may be writing over: the last
 * one known to be kept, and any sent since whose answer has not come. So the last
 * save before a tab closes is not refused because of the one just before it. A
 * mark in none of those is another device's: nothing is overwritten, and the
 * person is shown both.
 */

import * as React from 'react';
import { z } from 'zod';

import { APIClientError, apiClient } from '@/lib/api/client';
import {
  MAX_DRAFT_MARKS,
  reflectionDraftSchema,
  saysTheSame,
  type DiscoveryAnswer,
  type ReflectionDraft,
  type SaveReflectionDraft,
} from '@/lib/app/onboarding/discovery';
import { GATE_REQUIRED } from '@/lib/app/gateway/gate-codes';
import { logger } from '@/lib/logging';

export const DRAFT_ROUTE = '/api/v1/app/onboarding/discovery/draft';

export const SAVE_AFTER_MS = 1000;
/** The least time between two saves of one reflection while it is being written. */
export const SAVE_GAP_MS = 4000;
/** The longest anyone writes without a save, however steadily. */
export const LONGEST_WAIT_MS = 10_000;
/** After a failed save. The last is repeated. */
const TRY_AGAIN_MS = [5000, 10_000, 20_000, 30_000];
/** How long an answer waits for a save already sent. */
const WAIT_FOR_SAVE_MS = 10_000;
const WAIT_AT_SIGN_OUT_MS = 3000;
export const SIGN_OUT_UNSAVED =
  'Something you wrote is not saved yet, and signing out may lose it. Sign out anyway?';
/**
 * A browser finishes at most 64 KiB of such requests for a page that has gone.
 * The longest reflection fits in any script. One that did not would be sent as an
 * ordinary request, which the browser may drop: the save a moment after typing
 * is the one relied on.
 */
const KEEPALIVE_BYTES = 60_000;

const savedSchema = z.object({ savedAt: z.string().optional() });
const draftsSchema = z.object({ drafts: z.record(z.string(), reflectionDraftSchema) });
const movedSchema = z.object({ current: reflectionDraftSchema.nullable() });

/**
 * - `idle`: nothing to say. Something may be waiting for a pause.
 * - `saved`: what is on screen is what the server has.
 * - `failed`: the last save did not land. It is tried again.
 * - `refused`: the server will never take it. Nothing is tried again.
 * - `terms`: there are new terms to agree to first. It lands once they are.
 * - `moved`: another device saved since, and the person has not chosen yet.
 */
export type KeepStatus = 'idle' | 'saving' | 'saved' | 'failed' | 'refused' | 'terms' | 'moved';

export interface ReflectionView extends DiscoveryAnswer {
  status: KeepStatus;
  /** What another device saved, while the person chooses. */
  other: ReflectionDraft | null;
  /** There are words here that are not the saved answer. */
  unfinished: boolean;
  /** Something has been kept since this box was filled. */
  kept: boolean;
}

/** One save sent. An object, so two that removed the draft are still told apart. */
interface Sent {
  mark: string | null;
}

interface Entry {
  userId: string;
  questionId: string;
  /** The page editor's preview keeps nothing. */
  keeps: boolean;
  text: DiscoveryAnswer;
  /** The saved answer. */
  answer: DiscoveryAnswer | undefined;
  /** What the server has as a draft. */
  draft: DiscoveryAnswer | null;
  /** The saves this one may write over, the last one known to be kept first. */
  read: Sent[];
  /** The newest draft seen from the server, on its clock. */
  seenAt: string;
  status: KeepStatus;
  other: ReflectionDraft | null;
  kept: boolean;
  /** What the newest request on its way carries. */
  sending: { draft: DiscoveryAnswer | null } | null;
  running: Promise<boolean> | null;
  timer: ReturnType<typeof setTimeout> | null;
  waitingSince: number | null;
  sentAt: number;
  failures: number;
  retryAt: number;
  /** An answer is being saved: no draft is saved meanwhile. */
  held: boolean;
  view: ReflectionView;
}

const NOTHING: DiscoveryAnswer = { words: '' };
const NOTHING_KEPT: Sent = { mark: null };

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
/** Whose drafts have been read again since the page loaded, and what was there. */
const readAgain = new Set<string>();
const latest = new Map<string, ReflectionDraft>();
/** Someone has chosen to sign out: the browser does not ask them again. */
let signingOut = false;
const keyOf = (userId: string, questionId: string) => `${userId} ${questionId}`;

/** The draft these words need: none when there are none, or they are the answer. */
function draftOf(entry: Pick<Entry, 'text' | 'answer'>): DiscoveryAnswer | null {
  if (entry.text.words.trim() === '') return null;
  return entry.answer && saysTheSame(entry.text, entry.answer) ? null : entry.text;
}

function sameDraft(a: DiscoveryAnswer | null, b: DiscoveryAnswer | null): boolean {
  return a === null || b === null ? a === b : saysTheSame(a, b);
}

const isWaiting = (entry: Entry): boolean => !sameDraft(draftOf(entry), entry.draft);

function viewOf(
  entry: Pick<Entry, 'text' | 'answer' | 'draft' | 'status' | 'other' | 'kept'>
): ReflectionView {
  return {
    ...entry.text,
    status: entry.status,
    other: entry.other,
    unfinished: draftOf(entry) !== null,
    kept: entry.kept,
  };
}

/** Publish an entry's state. */
function show(entry: Entry, change: Partial<Entry> = {}): void {
  Object.assign(entry, change);
  entry.view = viewOf(entry);
  guardUnload();
  for (const listener of listeners) listener();
}

function fill(
  answer: DiscoveryAnswer | undefined,
  stored: ReflectionDraft | undefined
): Pick<Entry, 'text' | 'answer' | 'draft' | 'read' | 'seenAt' | 'status' | 'other' | 'kept'> {
  const draft = stored
    ? { words: stored.words, ...(stored.branch && { branch: stored.branch }) }
    : null;
  return {
    text: draft ?? answer ?? NOTHING,
    answer,
    draft,
    read: [stored ? { mark: stored.savedAs } : NOTHING_KEPT],
    seenAt: stored?.savedAt ?? '',
    status: 'idle',
    other: null,
    kept: false,
  };
}

function entryFor(
  userId: string,
  questionId: string,
  answer: DiscoveryAnswer | undefined,
  stored: ReflectionDraft | undefined,
  keeps: boolean
): Entry {
  const key = keyOf(userId, questionId);
  let entry = entries.get(key);
  if (!entry) {
    const reread = latest.get(key);
    const newest = reread && reread.savedAt > (stored?.savedAt ?? '') ? reread : stored;
    const filled = fill(answer, newest);
    entry = {
      ...filled,
      userId,
      questionId,
      keeps,
      sending: null,
      running: null,
      timer: null,
      waitingSince: null,
      sentAt: -Infinity,
      failures: 0,
      retryAt: -Infinity,
      held: false,
      view: viewOf(filled),
    };
    entries.set(key, entry);
  }
  return entry;
}

/** Take what the server says now, where nothing here is newer. */
function meet(
  entry: Entry,
  answer: DiscoveryAnswer | undefined,
  stored: ReflectionDraft | undefined
): void {
  const untouched = !isWaiting(entry) && !entry.running && !entry.other;
  if (stored && stored.savedAt > entry.seenAt && untouched) {
    show(entry, fill(answer, stored));
    return;
  }
  if (saysTheSame(entry.answer ?? NOTHING, answer ?? NOTHING)) return;
  if (untouched && !stored) {
    // Finished, changed or removed elsewhere, and no draft left: what is here is
    // the older of the two. Its saves are still named, so were a draft there
    // after all (it could not be read), it is ours to write over.
    show(entry, { ...fill(answer, undefined), read: [NOTHING_KEPT, ...entry.read] });
    return;
  }
  show(entry, { answer });
}

// ============================================================================
// Saving
// ============================================================================

function clearTimer(entry: Entry): void {
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
}

function schedule(entry: Entry): void {
  clearTimer(entry);
  if (!entry.keeps || entry.held || entry.other || !isWaiting(entry)) return;
  const now = Date.now();
  entry.waitingSince ??= now;
  const at = Math.max(
    Math.min(now + SAVE_AFTER_MS, entry.waitingSince + LONGEST_WAIT_MS),
    entry.sentAt + SAVE_GAP_MS,
    entry.retryAt
  );
  entry.timer = setTimeout(() => void sendOnce(entry), at - now);
}

/** The marks a request names: the last known to be kept, then the newest. */
function named(read: readonly Sent[]): SaveReflectionDraft['read'] {
  const marks = [...new Set(read.map((sent) => sent.mark))];
  return marks.length <= MAX_DRAFT_MARKS ? marks : [marks[0], ...marks.slice(1 - MAX_DRAFT_MARKS)];
}

/** The states a save leaves behind when it did not land. */
const UNKEPT = ['failed', 'refused', 'terms'] as const;
type Unkept = (typeof UNKEPT)[number];
const isUnkept = (status: KeepStatus): status is Unkept => UNKEPT.some((one) => one === status);

/** How a save failed, which is whether sending the same thing again could work. */
function failureOf(caught: unknown): Unkept {
  if (!(caught instanceof APIClientError)) return 'failed';
  if (caught.code === GATE_REQUIRED) return 'terms';
  const { status } = caught;
  return status === undefined || status >= 500 || [401, 408, 429].includes(status)
    ? 'failed'
    : 'refused';
}

/** Keep what is on screen now. Resolves to whether it, or something newer, landed. */
async function send(entry: Entry): Promise<boolean> {
  clearTimer(entry);
  const draft = draftOf(entry);
  const savedAs = crypto.randomUUID();
  const sent: Sent = { mark: draft ? savedAs : null };
  const body: SaveReflectionDraft = {
    userId: entry.userId,
    questionId: entry.questionId,
    words: draft?.words ?? '',
    ...(draft?.branch && { branch: draft.branch }),
    savedAs,
    read: named(entry.read),
  };
  const sending = { draft };
  entry.read = [...entry.read, sent];
  entry.sending = sending;
  entry.sentAt = Date.now();
  entry.waitingSince = null;
  // A save that keeps failing goes on saying so until one lands.
  show(entry, isUnkept(entry.status) ? {} : { status: 'saving' });

  /** Where this save stands, or -1 when a later one has already been heard from. */
  const place = (): number => entry.read.indexOf(sent);
  try {
    const answered = await apiClient.put<unknown>(DRAFT_ROUTE, {
      body,
      options: { keepalive: new Blob([JSON.stringify(body)]).size < KEEPALIVE_BYTES },
    });
    if (place() === -1) {
      // A removal sent after this one got there first, so this put the words
      // back. They are taken away again.
      if (draft && entry.draft === null) {
        entry.draft = draft;
        entry.read = [sent, ...entry.read];
      }
      // A pause that ended while this was on its way has had its save spent on it.
      schedule(entry);
      return true;
    }
    const parsed = savedSchema.safeParse(answered);
    entry.read = entry.read.slice(place());
    entry.draft = draft;
    entry.seenAt = (parsed.success && parsed.data.savedAt) || entry.seenAt;
    entry.failures = 0;
    entry.retryAt = -Infinity;
    show(entry, {
      status: draft && !isWaiting(entry) ? 'saved' : 'idle',
      kept: entry.kept || draft !== null,
    });
    schedule(entry);
    return true;
  } catch (caught) {
    if (place() === -1) {
      schedule(entry);
      return true;
    }
    const moved =
      caught instanceof APIClientError && caught.status === 409
        ? movedSchema.safeParse(caught.details)
        : null;
    if (moved?.success) return onMoved(entry, moved.data.current);

    // Never the words: only which question, and what went wrong.
    logger.warn('An unfinished reflection did not save', {
      questionId: entry.questionId,
      error: String(caught),
    });
    const status = failureOf(caught);
    if (status !== 'refused') {
      const wait = TRY_AGAIN_MS[Math.min(entry.failures, TRY_AGAIN_MS.length - 1)];
      entry.failures += 1;
      entry.retryAt = Date.now() + wait;
      schedule(entry);
    }
    show(entry, { status });
    return false;
  } finally {
    if (entry.sending === sending) entry.sending = null;
  }
}

/** Refused: `current` is what is kept there now, and none of it was read here. */
function onMoved(entry: Entry, current: ReflectionDraft | null): boolean {
  // Ours after all: a save whose answer never came, and which was not named
  // because it was too long ago or not yet sent. The next is written over it.
  const ours = current ? entry.read.findIndex((sent) => sent.mark === current.savedAs) : -1;
  if (current && ours !== -1) {
    entry.draft = current;
    entry.read = entry.read.slice(ours);
    entry.seenAt = current.savedAt;
    entry.failures = 0;
    entry.retryAt = -Infinity;
    show(entry, { status: isWaiting(entry) ? 'idle' : 'saved', kept: true });
    schedule(entry);
    return true;
  }
  if (current === null) {
    // Finished or emptied elsewhere. There is nothing to write over, so what is
    // here is kept as new.
    entry.draft = null;
    entry.read = [NOTHING_KEPT];
    show(entry, { status: 'idle' });
    schedule(entry);
    return true;
  }
  entry.seenAt = current.savedAt;
  if (sameDraft(draftOf(entry), current)) {
    show(entry, { ...fill(entry.answer, current), text: entry.text, status: 'saved', kept: true });
    return true;
  }
  show(entry, { status: 'moved', other: current });
  return false;
}

function sendOnce(entry: Entry): Promise<boolean> {
  entry.running ??= send(entry).finally(() => {
    entry.running = null;
  });
  return entry.running;
}

/** Everything typed so far is on the server, or it is not and this says so. */
async function keepNow(entry: Entry): Promise<boolean> {
  while (entry.running || isWaiting(entry)) {
    if (entry.other || !(await sendOnce(entry))) return false;
  }
  return entry.other === null;
}

// ============================================================================
// Leaving the page
// ============================================================================

function sendWhatIsLeft(): void {
  for (const entry of entries.values()) {
    if (!entry.keeps || entry.other) continue;
    // What is on its way arrives after the page has gone, so that is what the
    // server will have: words deleted since it was sent still have to go.
    const settled = entry.sending
      ? sameDraft(entry.sending.draft, draftOf(entry))
      : !isWaiting(entry);
    if (!settled) void send(entry);
  }
}

function onVisibility(): void {
  if (document.visibilityState === 'hidden') sendWhatIsLeft();
}

/**
 * Read what is kept once more, after the page has loaded. A page reloaded just
 * after typing is drawn before the last save of the one it replaces has landed,
 * so without this it would show the words before those, and take the person's own
 * last sentence for another device's.
 */
async function readOnceMore(userId: string): Promise<void> {
  if (readAgain.has(userId)) return;
  readAgain.add(userId);
  try {
    const { drafts } = draftsSchema.parse(await apiClient.get<unknown>(DRAFT_ROUTE));
    for (const [questionId, draft] of Object.entries(drafts)) {
      const key = keyOf(userId, questionId);
      latest.set(key, draft);
      const entry = entries.get(key);
      if (entry) meet(entry, entry.answer, draft);
    }
  } catch (caught) {
    // Nothing is lost: a save over words not seen here is refused, and shown.
    logger.warn('Unfinished reflections could not be read again', {
      error: caught instanceof Error ? caught.name : typeof caught,
    });
  }
}

/** Listened for once, by whichever box is first. */
function watchPage(): void {
  window.addEventListener('pagehide', sendWhatIsLeft);
  document.addEventListener('visibilitychange', onVisibility);
}

const ask = (event: BeforeUnloadEvent): void => event.preventDefault();

/** The browser asks before leaving, only while something here cannot be saved. */
function guardUnload(): void {
  const stuck = [...entries.values()].some(
    (entry) => entry.keeps && (entry.other !== null || (isUnkept(entry.status) && isWaiting(entry)))
  );
  if (stuck && !signingOut) window.addEventListener('beforeunload', ask);
  else window.removeEventListener('beforeunload', ask);
}

// ============================================================================
// For the surface
// ============================================================================

/** For tests: forget everything typed. */
export function forgetReflections(): void {
  for (const entry of entries.values()) clearTimer(entry);
  entries.clear();
  readAgain.clear();
  latest.clear();
  signingOut = false;
  if (typeof window === 'undefined') return;
  guardUnload();
  window.removeEventListener('pagehide', sendWhatIsLeft);
  document.removeEventListener('visibilitychange', onVisibility);
}

/** A question whose words the server does not have, and why. */
export interface NotKept {
  questionId: string;
  why: Unkept | 'moved';
}

/**
 * Keep everything `userId` has typed on `questionIds` now, on whichever question.
 * Resolves to the first one whose words the server does not have, or `null`.
 */
export async function keepReflections(
  userId: string,
  questionIds: readonly string[]
): Promise<NotKept | null> {
  const kept = await Promise.all(
    questionIds.map((id) => {
      const entry = entries.get(keyOf(userId, id));
      return entry ? keepNow(entry) : Promise.resolve(true);
    })
  );
  const failed = kept.indexOf(false);
  if (failed === -1) return null;
  const questionId = questionIds[failed];
  const status = entries.get(keyOf(userId, questionId))?.status ?? 'failed';
  return { questionId, why: status === 'moved' || isUnkept(status) ? status : 'failed' };
}

/**
 * Someone is signing out, and after that the server would refuse their words.
 * Resolves to whether they may: at once with everything saved, and otherwise
 * when they say so. Never holds them up for long.
 */
export async function keepBeforeSignOut(): Promise<boolean> {
  const waiting = [...entries.values()].filter(
    (entry) => entry.keeps && (entry.other !== null || entry.running !== null || isWaiting(entry))
  );
  if (waiting.length === 0) return true;
  const kept = await Promise.race([
    Promise.all(waiting.map(keepNow)).then((all) => all.every(Boolean)),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), WAIT_AT_SIGN_OUT_MS)),
  ]);
  if (!kept && !window.confirm(SIGN_OUT_UNSAVED)) return false;
  // Asked once, here. Typing again, if signing out fails, brings the guard back.
  signingOut = true;
  guardUnload();
  return true;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The questions with words on them that are not a saved answer. */
export function useUnfinished(
  userId: string,
  questions: readonly { id: string }[],
  stored: Readonly<Record<string, ReflectionDraft>>
): ReadonlySet<string> {
  const listed = (unfinished: (id: string) => boolean): string =>
    questions
      .map((q) => q.id)
      .filter(unfinished)
      .join('\n');
  const ids = React.useSyncExternalStore(
    subscribe,
    () =>
      listed((id) => entries.get(keyOf(userId, id))?.view.unfinished ?? stored[id] !== undefined),
    () => listed((id) => stored[id] !== undefined)
  );
  // What was read once more belongs to the props this was drawn with. Coming back
  // brings newer ones, and an answer may have been removed in between.
  React.useEffect(() => () => latest.clear(), []);
  return React.useMemo(() => new Set(ids.split('\n').filter(Boolean)), [ids]);
}

export interface UseReflection extends ReflectionView {
  /** Written before this box was opened, and not finished. */
  restored: boolean;
  change: (part: Partial<DiscoveryAnswer>) => void;
  /** Another device saved since: keep what is here, or take what is there. */
  choose: (which: 'here' | 'there') => void;
  /** An answer is about to be saved. Resolves to the unfinished saves it finishes. */
  hold: () => Promise<SaveReflectionDraft['read']>;
  /** The answer landed as `answer`, or, with none, it did not. */
  release: (answer?: DiscoveryAnswer) => void;
}

/**
 * One question's reflection as it is being written: what was left unfinished,
 * else the saved answer, else nothing.
 */
export function useReflection({
  userId,
  questionId,
  saved,
  stored,
  keeps,
}: {
  userId: string;
  questionId: string;
  saved: DiscoveryAnswer | undefined;
  /** The draft the server had when the page was drawn. */
  stored: ReflectionDraft | undefined;
  /** Save as they write. Off in the page editor's preview. */
  keeps: boolean;
}): UseReflection {
  const entry = (): Entry => entryFor(userId, questionId, saved, stored, keeps);
  const [drawn] = React.useState(() => viewOf(fill(saved, stored)));
  const view = React.useSyncExternalStore(
    subscribe,
    () => entry().view,
    () => drawn
  );
  const [restored] = React.useState(view.unfinished);

  React.useEffect(() => {
    watchPage();
    meet(entryFor(userId, questionId, saved, stored, keeps), saved, stored);
    if (keeps) void readOnceMore(userId);
  }, [userId, questionId, saved, stored, keeps]);

  return {
    ...view,
    restored,
    change: (part) => {
      const now = entry();
      signingOut = false;
      now.text = { ...now.text, ...part };
      const settled = !isWaiting(now) && !now.running;
      if (settled || !(isUnkept(now.status) || now.status === 'moved')) {
        now.status = now.other ? 'moved' : settled && now.draft ? 'saved' : 'idle';
      }
      show(now);
      schedule(now);
    },
    choose: (which) => {
      const now = entry();
      if (!now.other) return;
      const taken = fill(now.answer, now.other);
      if (which === 'there') {
        show(now, { ...taken, status: 'saved', kept: true });
        return;
      }
      show(now, { ...taken, text: now.text, kept: now.kept });
      void sendOnce(now);
    },
    hold: async () => {
      const now = entry();
      now.held = true;
      clearTimer(now);
      if (now.running) {
        await Promise.race([
          now.running,
          new Promise((resolve) => setTimeout(resolve, WAIT_FOR_SAVE_MS)),
        ]);
        clearTimer(now);
      }
      return named(now.read);
    },
    release: (answer) => {
      const now = entry();
      now.held = false;
      if (!answer) {
        schedule(now);
        return;
      }
      clearTimer(now);
      now.waitingSince = null;
      now.failures = 0;
      now.retryAt = -Infinity;
      show(now, {
        text: answer,
        answer,
        draft: null,
        // Still named: if the answer could not remove its draft, that draft is
        // ours to write over, not another device's.
        read: [NOTHING_KEPT, ...now.read],
        status: 'idle',
        other: null,
        kept: false,
      });
    },
  };
}
