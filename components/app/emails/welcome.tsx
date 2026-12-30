import * as React from 'react';
import { Button, Section, Text } from '@react-email/components';

import { applyFirstName } from '@/components/app/content/authored-document';
import { CardLink, LelaneaEmail, styles } from '@/components/app/emails/lelanea-email';
import { PageText } from '@/components/app/content/page-text';
import { paragraphsOf } from '@/lib/app/content/page-definitions';
import { NO_MARKS, type ShownWords } from '@/lib/app/content/page-preview';
import { getPageWords } from '@/lib/app/content/page-store';
import { AUTH_LANDING_ROUTE } from '@/lib/auth-landing/route';
import { firstNameFrom } from '@/lib/app/onboarding/first-name';
import { BRAND } from '@/lib/brand';

/**
 * The welcome email — her words, not the platform's.
 *
 * Registered through `lib/app/emails.ts`; `emails/welcome.tsx` is Sunrise's and
 * is not edited. Takes the platform's `welcome` props unchanged
 * (`EmailPropsMap['welcome']` in `lib/email/registry.ts`).
 *
 * ## The words are this email's own (t-199)
 *
 * They are the `welcome_email` page in `app_page`: the greeting, what happens
 * next, and the button. The greeting began as the opening beats of the welcome
 * statement, and until t-199 it was cut from that document as it stood, so a
 * rewrite of the statement rewrote this email. A blank line starts a new beat,
 * each set on its own line.
 *
 * ## The words are read inside a child component, not in the template body
 *
 * `resolveEmailTemplate` calls the template as a plain function while the
 * argument to `sendEmail()` is still being built — BEFORE the `.catch()` the
 * signup after-hook relies on for "a failed welcome never fails signup". A
 * throw in the template body (an unseeded database, a row that fails
 * validation) would therefore abort account creation rather than log a failed
 * email. `WelcomeWords` moves the read into `render()`, which runs inside
 * `sendEmail`'s own `try`, so the failure domain is the one the platform
 * designed for. It is an async component: `@react-email/render` waits for
 * every suspended component before it serialises (`stream.allReady`), so the
 * database read completes inside that same `try`.
 *
 * ## The first name
 *
 * The merge field takes the reader's first name, or the sentence closes over
 * the gap ("Welcome." — decision D7, `applyFirstName`). Which names count as
 * none — including the platform's `'User'` stand-in — is `firstNameFrom`'s
 * rule (`lib/app/onboarding/first-name.ts`), shared with the in-app Initiation
 * so the two greetings cannot disagree.
 */

export interface WelcomeEmailProps {
  userName: string;
  userEmail: string;
  /** The app's origin, e.g. `https://lelanea.com`. */
  baseUrl: string;
  /** An admin's draft, marked for the page editor (t-200). Never set when sending. */
  draft?: ShownWords<'welcome_email'>;
}

/** Everything the email says in its own words, read at render time (see the docblock). */
async function WelcomeWords({
  firstName,
  beginUrl,
  draft,
}: {
  firstName: string | null;
  beginUrl: string;
  draft?: WelcomeEmailProps['draft'];
}): Promise<React.ReactElement> {
  const { words, marks } = draft ?? {
    words: await getPageWords('welcome_email'),
    marks: NO_MARKS,
  };
  // The editor shows the merge field itself: it is what is being edited.
  const greeting = draft ? words.greeting : applyFirstName(words.greeting, firstName);

  return (
    <>
      {paragraphsOf(greeting).map((beat, i) => (
        <Text key={i} style={styles.beat} className="lelanea-heading" {...marks.field('greeting')}>
          <PageText text={beat} />
        </Text>
      ))}

      {paragraphsOf(words.next_steps).map((paragraph, i) => (
        <Text
          key={i}
          style={i === 0 ? { ...styles.text, marginTop: '24px' } : styles.text}
          className="lelanea-text"
          {...marks.field('next_steps')}
        >
          <PageText text={paragraph} />
        </Text>
      ))}

      <Section style={styles.buttonRow}>
        <Button href={beginUrl} style={styles.button}>
          <span {...marks.field('button')}>{words.button}</span>
        </Button>
      </Section>
    </>
  );
}

export default function WelcomeEmail({
  userName,
  userEmail,
  baseUrl,
  draft,
}: WelcomeEmailProps): React.ReactElement {
  const firstName = firstNameFrom(userName);
  const beginUrl = `${baseUrl}${AUTH_LANDING_ROUTE}`;

  return (
    <LelaneaEmail
      preview={`Welcome to ${BRAND.name}.`}
      baseUrl={baseUrl}
      reason={`You are receiving this because an account was created at ${BRAND.name} for ${userEmail}.`}
    >
      <WelcomeWords firstName={firstName} beginUrl={beginUrl} draft={draft} />

      <Text style={styles.small} className="lelanea-muted">
        If the button does not work, open this link: <CardLink href={beginUrl}>{beginUrl}</CardLink>
      </Text>
    </LelaneaEmail>
  );
}
