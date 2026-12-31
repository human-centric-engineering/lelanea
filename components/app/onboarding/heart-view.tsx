import { AuthoredBlocks } from '@/components/app/content/authored-document';
import type { HeartContent } from '@/components/app/onboarding/heart';
import type { ReadingPiece } from '@/components/app/onboarding/reading-view';
import type { FoundationalDocumentDetail } from '@/lib/app/content/document-view';
import type { ShownWords } from '@/lib/app/content/page-preview';
import { requireDocument } from '@/lib/app/content/sections';
import { LEGAL_WORDS, readTitle } from '@/lib/app/onboarding/heart';

/**
 * What the Heart page shows: its own words, and the six documents it opens,
 * whole (f-introduction t-206).
 *
 * For the stepper, with what is published, and for the page editor's preview,
 * with the draft and its marks. Each piece is named by this page's words, never
 * by its document's title (`lib/app/onboarding/heart.ts`). The two legal
 * documents put their real names in the subtitle, which their link already
 * says, so theirs is left out.
 */
export async function loadHeart(
  { words, marks }: ShownWords<'heart'>,
  firstName: string | null
): Promise<HeartContent> {
  const [intention, mission, guide, lineage, disclaimer, terms] = await Promise.all([
    requireDocument('the_heart_behind_lelanea'),
    requireDocument('the_mission'),
    requireDocument('about_the_creator'),
    requireDocument('the_lineage_of_lelanea'),
    requireDocument('disclaimer'),
    requireDocument('terms_of_use'),
  ]);

  const piece = (
    title: string,
    { blocks, renderStyle }: FoundationalDocumentDetail,
    subtitle: string | null = null
  ): ReadingPiece => ({
    title,
    subtitle,
    body: (
      <AuthoredBlocks
        blocks={blocks}
        renderStyle={renderStyle}
        firstName={firstName}
        baseLevel={3}
      />
    ),
  });

  return {
    words,
    marks: Object.fromEntries(Object.keys(words).map((key) => [key, marks.field(key)])),
    pieces: {
      the_heart_behind_lelanea: piece(
        readTitle('the_heart_behind_lelanea', words),
        intention,
        intention.subtitle
      ),
      the_mission: piece(readTitle('the_mission', words), mission, mission.subtitle),
      about_the_creator: piece(readTitle('about_the_creator', words), guide, guide.subtitle),
      the_lineage_of_lelanea: piece(
        readTitle('the_lineage_of_lelanea', words),
        lineage,
        lineage.subtitle
      ),
      disclaimer: piece(words[LEGAL_WORDS.disclaimer], disclaimer),
      terms_of_use: piece(words[LEGAL_WORDS.terms_of_use], terms),
    },
  };
}
