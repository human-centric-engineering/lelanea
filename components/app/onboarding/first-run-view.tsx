import type * as React from 'react';

import { FirstRun, type FirstRunStep } from '@/components/app/onboarding/first-run';
import { loadHeart } from '@/components/app/onboarding/heart-view';
import { loadInvitation } from '@/components/app/onboarding/invitation-view';
import { getShownWords } from '@/lib/app/content/page-preview';
import { firstNameFrom } from '@/lib/app/onboarding/first-name';
import type { FirstRunBeat } from '@/lib/app/onboarding/first-run';
import { logger } from '@/lib/logging';

async function loadStep(beat: FirstRunBeat, firstName: string | null): Promise<FirstRunStep> {
  switch (beat) {
    case 'initiation':
      return {
        beat,
        invitation: await loadInvitation(await getShownWords('invitation'), firstName),
      };
    case 'heart':
      return { beat, heart: await loadHeart(await getShownWords('heart'), firstName) };
  }
}

/**
 * The first-run sequence's server half: her words, read from the database and
 * rendered here, handed to the client stepper as finished markup.
 *
 * Rendered on the server so the documents never ship as data and the
 * Invitation paints with the name in it on first load, as the welcome email
 * does. Only the beats still `pending` are loaded.
 *
 * The name goes through `firstNameFrom`, the rule the welcome email uses: a
 * blank name, or the platform's `'User'` stand-in, is no name, and
 * `applyFirstName` closes the sentence over the gap.
 *
 * If a document or a stage's words cannot be read (an unseeded database, a row that fails
 * validation), this logs and renders nothing, leaving the conversation. A
 * welcome that cannot be shown must not become an error page over the shell,
 * and nothing is recorded, so it is shown on a later entry.
 */
export async function FirstRunView({
  userId,
  pending,
  userName,
  children,
}: {
  userId: string;
  pending: readonly FirstRunBeat[];
  userName: string | null | undefined;
  /** What follows the last beat (t-104's questions), rendered by the stepper. */
  children?: React.ReactNode;
}) {
  const firstName = firstNameFrom(userName);

  let steps: FirstRunStep[];
  try {
    steps = await Promise.all(pending.map((beat) => loadStep(beat, firstName)));
  } catch (error) {
    logger.error('First-run sequence could not be loaded', error, { pending });
    // Not `children`: the questions come after the welcome, never instead of it.
    return null;
  }

  return (
    <FirstRun userId={userId} steps={steps}>
      {children}
    </FirstRun>
  );
}
