/**
 * The first-run rules (t-103): which beats exist, in what order, how each is
 * keyed in the onboarding node's `progress`, and what is still to come.
 *
 * @see lib/app/onboarding/first-run.ts
 */

import { describe, expect, it } from 'vitest';

import {
  FIRST_RUN_BEATS,
  firstRunBeatSchema,
  NOTHING_RECORDED,
  offeredKeyFor,
  ONBOARDING_READS,
  type OnboardingRead,
  pendingBeats,
  progressFromLedger,
  progressKeyFor,
  readPath,
} from '@/lib/app/onboarding/first-run';
import { seededDocumentRows } from '@/tests/helpers/app/foundational-documents';

describe('the reads', () => {
  it('are heart, mission, creator, lineage, in that order', () => {
    expect(ONBOARDING_READS).toEqual([
      'the_heart_behind_lelanea',
      'the_mission',
      'about_the_creator',
      'the_lineage_of_lelanea',
    ]);
  });

  it('are each a document the seed writes', () => {
    const ids = new Set(seededDocumentRows().map((row) => row.slug));
    for (const id of ONBOARDING_READS) expect(ids.has(id), id).toBe(true);
  });

  it('open in the shell', () => {
    expect(readPath('the_mission')).toBe('/app/read/the_mission');
  });
});

describe('the beats', () => {
  it('welcome first, then orient', () => {
    expect(FIRST_RUN_BEATS).toEqual(['initiation', 'heart']);
  });

  it('are each recorded under their own flat key, so a shallow merge loses none', () => {
    expect(FIRST_RUN_BEATS.map(progressKeyFor)).toEqual(['initiation_shown_at', 'heart_shown_at']);
  });

  it('accepts exactly those beats on the wire, and none of the old steps', () => {
    for (const beat of FIRST_RUN_BEATS) {
      expect(firstRunBeatSchema.safeParse({ beat }).success, beat).toBe(true);
    }
    for (const beat of ['read:the_mission', 'invitation', 'welcome', '']) {
      expect(firstRunBeatSchema.safeParse({ beat }).success, beat).toBe(false);
    }
  });
});

/** What the four old steps left behind for someone who got as far as `reads`. */
const offered = (...reads: OnboardingRead[]): Record<string, string> => ({
  initiation_shown_at: '2026-09-30T10:00:00.000Z',
  ...Object.fromEntries(reads.map((read) => [offeredKeyFor(read), '2026-09-30T10:05:00.000Z'])),
});

describe('progressFromLedger', () => {
  it('reads nothing recorded from an empty or missing payload', () => {
    for (const payload of [null, undefined, {}, [], 'x', 3]) {
      expect(progressFromLedger(payload)).toEqual(NOTHING_RECORDED);
    }
  });

  it('reads its own keys and ignores anything else the module records there', () => {
    expect(
      progressFromLedger({ heart_shown_at: 't', discovery_started_at: 't', welcomed: true })
    ).toEqual({ initiation: false, heart: true });
  });

  it('counts a null tombstone as not recorded', () => {
    expect(progressFromLedger({ initiation_shown_at: null, heart_shown_at: null })).toEqual(
      NOTHING_RECORDED
    );
    const { [offeredKeyFor('the_mission')]: _mission, ...rest } = offered(...ONBOARDING_READS);
    expect(progressFromLedger({ ...rest, [offeredKeyFor('the_mission')]: null }).heart).toBe(false);
  });

  it('knows the keys the old steps wrote', () => {
    // On members' rows already, so this spelling can never change.
    expect(ONBOARDING_READS.map(offeredKeyFor)).toEqual([
      'read_offered_at:the_heart_behind_lelanea',
      'read_offered_at:the_mission',
      'read_offered_at:about_the_creator',
      'read_offered_at:the_lineage_of_lelanea',
    ]);
  });
});

describe('who meets the Heart page', () => {
  const pendingFor = (ledger: unknown) => pendingBeats(progressFromLedger(ledger));

  it('is someone new, after the Invitation', () => {
    expect(pendingFor({})).toEqual(['initiation', 'heart']);
  });

  it('is someone past the Invitation who was offered none of the old steps', () => {
    expect(pendingFor(offered())).toEqual(['heart']);
  });

  it.each(ONBOARDING_READS)('is someone offered every old step but %s, once', (missing) => {
    const ledger = offered(...ONBOARDING_READS.filter((read) => read !== missing));
    expect(pendingFor(ledger)).toEqual(['heart']);
    expect(pendingFor({ ...ledger, heart_shown_at: 't' })).toEqual([]);
  });

  it('is not someone offered all four', () => {
    expect(pendingFor(offered(...ONBOARDING_READS))).toEqual([]);
  });
});
