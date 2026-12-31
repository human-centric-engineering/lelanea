/**
 * The first-run sequence: the Invitation, then the Heart Behind Lelanea, each
 * once (§3.9, §15, t-103, t-206). **Pure** — no database, safe in a client
 * bundle. The reads and writes are in `first-run-store.ts`.
 *
 * ## The order is the description's
 *
 * §3.9 has the app welcome first and orient second. So the Invitation comes
 * first, by name, and then one page with the four pieces that orient: the
 * heart behind Lelanea, the mission, the creator, the lineage. After it the
 * sequence continues to the discovery questions (t-104).
 *
 * ## Each beat is recorded once, on the onboarding node
 *
 * "Has this person been shown it?" has to survive a reload, and it lives where
 * Daybreak keeps a node's once-only beats: `UserNodeState.progress` on the
 * `onboarding` node, written through `recordNodeProgress`. No table of ours.
 *
 * A beat is recorded when the person **moves past it**, by pressing the stage's
 * button. Not when it mounts, and not when a piece is opened. A person who
 * closes the tab a second into the welcome has not been welcomed, and meets it
 * again next time; one who has moved on never does.
 *
 * ## The four steps the Heart page replaced (t-206)
 *
 * Until t-206 the pieces were offered one after another, each a beat of its own
 * under `read_offered_at:<id>`. Nothing writes those keys now, and nothing
 * removes them: someone with all four has been offered everything the page
 * holds, so it is behind them. Someone with some of them meets it once, which
 * records it for good.
 *
 * ## One flat key per beat
 *
 * `recordNodeProgress` merges shallowly (`jsonb ||`), so beats held under one
 * key would be replaced by whichever write landed last. A key per beat merges
 * without loss. Each holds the ISO time it was recorded.
 */

import { z } from 'zod';

/**
 * The reads, in the order the page shows them: heart, mission, creator, lineage.
 * Foundational document ids, so each is edited where every other document is.
 */
export const ONBOARDING_READS = [
  'the_heart_behind_lelanea',
  'the_mission',
  'about_the_creator',
  'the_lineage_of_lelanea',
] as const;
export type OnboardingRead = (typeof ONBOARDING_READS)[number];

export function isOnboardingRead(id: string): id is OnboardingRead {
  return ONBOARDING_READS.some((read) => read === id);
}

/** Where the shell renders a read, in the workspace. */
export const READ_PATH_PREFIX = '/app/read';

export function readPath(id: OnboardingRead): string {
  return `${READ_PATH_PREFIX}/${id}`;
}

/**
 * What the person can move past: the Invitation, which keeps the name it was
 * first recorded under, and the Heart page.
 */
export const FIRST_RUN_BEATS = ['initiation', 'heart'] as const;
export type FirstRunBeat = (typeof FIRST_RUN_BEATS)[number];

export const firstRunBeatSchema = z.object({ beat: z.enum(FIRST_RUN_BEATS) });

const PROGRESS_KEYS: Readonly<Record<FirstRunBeat, string>> = {
  initiation: 'initiation_shown_at',
  heart: 'heart_shown_at',
};

/** The `progress` key a beat is recorded under. Flat — see the docblock. */
export function progressKeyFor(beat: FirstRunBeat): string {
  return PROGRESS_KEYS[beat];
}

/** Where the old step for one piece recorded that it had been offered. Read, never written. */
export function offeredKeyFor(read: OnboardingRead): string {
  return `read_offered_at:${read}`;
}

/** Which beats are behind the person. */
export type FirstRunProgress = Readonly<Record<FirstRunBeat, boolean>>;

export const NOTHING_RECORDED: FirstRunProgress = { initiation: false, heart: false };

/**
 * The first-run beats in a node's `progress` payload.
 *
 * The payload is shared with anything else the onboarding module records
 * there (the discovery questions do), so this reads only its own keys. A
 * key counts as recorded when it is present and not `null` —
 * `recordNodeProgress` stores a `null` as a tombstone, "recorded, and empty".
 */
export function progressFromLedger(progress: unknown): FirstRunProgress {
  if (progress === null || typeof progress !== 'object' || Array.isArray(progress)) {
    return NOTHING_RECORDED;
  }
  const ledger = new Map<string, unknown>(Object.entries(progress));
  const recorded = (key: string): boolean => (ledger.get(key) ?? null) !== null;
  return {
    initiation: recorded(progressKeyFor('initiation')),
    heart:
      recorded(progressKeyFor('heart')) ||
      ONBOARDING_READS.every((read) => recorded(offeredKeyFor(read))),
  };
}

/** The beats not yet recorded, in order. Empty when the sequence is over. */
export function pendingBeats(progress: FirstRunProgress): FirstRunBeat[] {
  return FIRST_RUN_BEATS.filter((beat) => !progress[beat]);
}
