/**
 * The Heart Behind Lelanea, stage 2 of the introduction (f-introduction t-206):
 * which piece each card opens, and what each piece is called inside the app.
 * **Pure** — safe in a client bundle.
 *
 * ## One piece, one name
 *
 * The first card is The Intention, though the document it opens is titled The
 * Heart Behind Lelanea, which is the page's own name. So inside the app a piece
 * is called what its card says: here, in the resources drawer and at
 * `/app/read/<id>`. All of them read it from the page's words, so an admin's
 * edit reaches every one. The public site keeps each document's own title.
 */

import type { PageWords } from '@/lib/app/content/page-definitions';
import { ONBOARDING_READS, type OnboardingRead } from '@/lib/app/onboarding/first-run';

type HeartWord = keyof PageWords<'heart'>;

/** The page's words that name each piece, and the line beneath. */
export const CARD_WORDS: Readonly<Record<OnboardingRead, { title: HeartWord; line: HeartWord }>> = {
  the_heart_behind_lelanea: { title: 'intention_title', line: 'intention_line' },
  the_mission: { title: 'mission_title', line: 'mission_line' },
  about_the_creator: { title: 'guide_title', line: 'guide_line' },
  the_lineage_of_lelanea: { title: 'lineage_title', line: 'lineage_line' },
};

/** The page's quieter links: agreed to before the introduction, and open to read again. */
export const LEGAL_WORDS = {
  disclaimer: 'disclaimer_link',
  terms_of_use: 'terms_link',
} as const satisfies Readonly<Record<string, HeartWord>>;
export type LegalPiece = keyof typeof LEGAL_WORDS;

export const LEGAL_PIECES: readonly LegalPiece[] = ['disclaimer', 'terms_of_use'];

/** Everything the page opens, by document id. */
export type HeartPiece = OnboardingRead | LegalPiece;

const HEART_PIECES: readonly HeartPiece[] = [...ONBOARDING_READS, ...LEGAL_PIECES];

export function isHeartPiece(id: string): id is HeartPiece {
  return HEART_PIECES.some((piece) => piece === id);
}

/** What a piece is called inside the app. */
export function readTitle(id: OnboardingRead, words: PageWords<'heart'>): string {
  return words[CARD_WORDS[id].title];
}

/** One piece as its card names it. */
export interface ReadCard {
  id: OnboardingRead;
  title: string;
  line: string;
}

/** The four pieces in the page's order, as their cards name them. */
export function readCards(words: PageWords<'heart'>): ReadCard[] {
  return ONBOARDING_READS.map((id) => ({
    id,
    title: readTitle(id, words),
    line: words[CARD_WORDS[id].line],
  }));
}
