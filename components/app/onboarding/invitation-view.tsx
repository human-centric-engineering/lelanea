import { applyFirstName, AuthoredBlocks } from '@/components/app/content/authored-document';
import type { InvitationContent } from '@/components/app/onboarding/invitation';
import { pageDefinition, type PageWords } from '@/lib/app/content/page-definitions';
import type { ShownWords } from '@/lib/app/content/page-preview';
import { requireDocument } from '@/lib/app/content/sections';

/** The welcome statement's document id: `surface: first_run_welcome`. */
export const WELCOME_DOCUMENT = 'the_initiation';

/**
 * What the Invitation shows: its own words, and the welcome statement.
 *
 * For the stepper, with what is published, and for the page editor's preview,
 * with the draft and its marks. The statement is the document's text only. Its
 * title is not shown: the screen has a heading of its own, and an install that
 * was never given Lelañea's rewrite still holds the old title.
 */
export async function loadInvitation(
  { words, marks }: ShownWords<'invitation'>,
  firstName: string | null
): Promise<InvitationContent> {
  const statement = await requireDocument(WELCOME_DOCUMENT);
  const keys = (pageDefinition('invitation')?.fields ?? []).map((field) => field.key);
  return {
    words: { ...words, welcome: applyFirstName(words.welcome, firstName) } satisfies PageWords,
    marks: Object.fromEntries(keys.map((key) => [key, marks.field(key)])),
    statement: (
      <AuthoredBlocks
        blocks={statement.blocks}
        renderStyle={statement.renderStyle}
        firstName={firstName}
        baseLevel={2}
      />
    ),
  };
}
