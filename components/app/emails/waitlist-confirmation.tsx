import * as React from 'react';
import { Text } from '@react-email/components';

import { LelaneaEmail, styles } from '@/components/app/emails/lelanea-email';
import { PageText } from '@/components/app/content/page-text';
import { paragraphsOf } from '@/lib/app/content/page-definitions';
import { NO_MARKS, type ShownWords } from '@/lib/app/content/page-preview';
import { getPageWords } from '@/lib/app/content/page-store';
import { BRAND } from '@/lib/brand';

/**
 * The waitlist confirmation — the one email a joiner gets, and the whole of it.
 *
 * Not a platform kind: `lib/email/registry.ts` has no waitlist email to
 * override, so this is sent by `lib/app/waitlist/confirmation.ts` directly,
 * from the route, after the response has gone. It reverses **A8** ("no email is
 * sent") — owner ruling, t-37, 16 September 2026: a silent signup was the wrong
 * first contact for a list whose whole point is reaching these people.
 *
 * ## The words are this email's own (t-199)
 *
 * They are the `waitlist_email` page in `app_page`: the message, and what
 * happens next. The message began as the welcome statement's invitation, chosen
 * because it says what this is without greeting someone who has not arrived,
 * and until t-199 a rewrite of that statement rewrote this email. The first
 * line stays in code, because it carries the name (below).
 *
 * ## What happens next, honestly
 *
 * As first written: we will write when we open, we do not have a date, and this
 * is the only email until then. No date was invented; the test pins the absence
 * of a digit in the seeded words. **No unsubscribe, no preferences, no footer link** — owner
 * ruling: one transactional acknowledgement of something the person just asked
 * for is not a list they need a way off. The trigger to revisit is the first
 * *unsolicited* send — an "we are opening" note, a progress update — which is
 * marketing and needs a way out; whoever builds that send revisits this.
 *
 * ## The address is unverified
 *
 * A stranger can type anyone's address, so the footer says why this arrived and
 * that nothing more will — the honest minimum for mail to an address nobody has
 * proved they own. The send is on first join only (see `confirmation.ts`), so
 * one email per address STRING is the most this can ever cause — per inbox it
 * is bounded by the form's 5/hour/IP, since plus-addressing makes new strings.
 * And the only free text that reaches the body is the first name, constrained
 * above so it cannot carry a link or a sentence.
 *
 * ## Read at render time
 *
 * The database read lives in an async child component for the reason
 * `welcome.tsx` gives: a content failure lands inside `render()`, inside
 * `sendEmail`'s own `try`, and is logged — never thrown at the caller.
 */

export interface WaitlistConfirmationEmailProps {
  /** The name they gave, or nothing. First name only is used. */
  name?: string | null;
  email: string;
  /** The app's origin, e.g. `https://lelanea.com`. */
  baseUrl: string;
  /** An admin's draft, marked for the page editor (t-200). Never set when sending. */
  draft?: ShownWords<'waitlist_email'>;
}

/**
 * What a first name may look like, to be reflected into mail: a letter first,
 * then letters (any script, with combining marks), an apostrophe or a hyphen,
 * at most forty. The leading letter is what keeps `---` or `''` from being
 * greeted.
 *
 * Deliberately narrow. `name` is free text from an anonymous form, and the
 * address it goes to is unverified — so anything reflected here is
 * attacker-chosen text at the top of a message from Lelanea's real sender, to a
 * person who may never have typed it. A URL as a "name" would arrive as a
 * clickable link. React escapes HTML; it cannot un-link what a mail client
 * auto-links. Nothing that fails this is a first name anyone is owed a
 * greeting by; the impersonal line stands in. Pinned by a test.
 */
const FIRST_NAME = /^\p{L}[\p{L}\p{M}'’-]{0,39}$/u;

/** First whitespace-separated part of a name if it looks like one, else `null`. */
export function firstNameOf(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first && FIRST_NAME.test(first) ? first : null;
}

async function WaitlistWords({
  draft,
}: Pick<WaitlistConfirmationEmailProps, 'draft'>): Promise<React.ReactElement> {
  const { words, marks } = draft ?? {
    words: await getPageWords('waitlist_email'),
    marks: NO_MARKS,
  };
  const next = paragraphsOf(words.what_next);
  return (
    <>
      {paragraphsOf(words.message).map((beat, i) => (
        <Text key={i} style={styles.beat} className="lelanea-heading" {...marks.field('message')}>
          <PageText text={beat} />
        </Text>
      ))}
      {next.map((paragraph, i) => (
        <Text
          key={i}
          style={{
            ...styles.text,
            ...(i === 0 ? { marginTop: '24px' } : {}),
            ...(i === next.length - 1 ? { marginBottom: 0 } : {}),
          }}
          className="lelanea-text"
          {...marks.field('what_next')}
        >
          <PageText text={paragraph} />
        </Text>
      ))}
    </>
  );
}

export default function WaitlistConfirmationEmail({
  name,
  email,
  baseUrl,
  draft,
}: WaitlistConfirmationEmailProps): React.ReactElement {
  const firstName = firstNameOf(name);

  return (
    <LelaneaEmail
      preview={`You are on the ${BRAND.name} list.`}
      baseUrl={baseUrl}
      reason={`You are receiving this because ${email} was added to the ${BRAND.name} waitlist. If that was not you, nothing more will come — this is the only email.`}
    >
      <Text style={{ ...styles.text, marginBottom: '24px' }} className="lelanea-text">
        {firstName ? `${firstName}, you are on the list.` : 'You are on the list.'}
      </Text>

      <WaitlistWords draft={draft} />
    </LelaneaEmail>
  );
}
