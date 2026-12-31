'use client';

import * as React from 'react';

import { Heart, type HeartContent } from '@/components/app/onboarding/heart';
import { Invitation, type InvitationContent } from '@/components/app/onboarding/invitation';
import { StageScreen } from '@/components/app/onboarding/stage';
import { useConsentBannerClearance } from '@/components/app/ui/consent-clearance';
import { apiClient } from '@/lib/api/client';
import type { FirstRunBeat } from '@/lib/app/onboarding/first-run';
import { logger } from '@/lib/logging';

/** The API each beat is recorded through as the person moves past it. */
export const FIRST_RUN_ROUTE = '/api/v1/app/onboarding/first-run';

/** A stage still to come, with everything it shows. */
export type FirstRunStep =
  { beat: 'initiation'; invitation: InvitationContent } | { beat: 'heart'; heart: HeartContent };

/**
 * The beats moved past since this page loaded.
 *
 * `/app`'s server output is the list of steps still pending when it rendered,
 * and the stepper's place in it is client state. So a Back navigation, which
 * restores `/app` from the router's cache, remounted the stepper at the start
 * of a list the person had finished, and so did coming back before the
 * records landed (`/code-review` round 2). Held at module scope, which lives
 * as long as the page, so a remount skips what is behind the person whatever
 * the server last said. A full reload clears it and reads the ledger again.
 */
const passed = new Map<string, Set<FirstRunBeat>>();

/** What `userId` has moved past on this page — per person, because a sign-in
 * after a session expired lands on the same loaded page (`/code-review` round 3). */
function passedBy(userId: string): Set<FirstRunBeat> {
  let beats = passed.get(userId);
  if (!beats) {
    beats = new Set();
    passed.set(userId, beats);
  }
  return beats;
}

/** For tests: forget what this page has moved past. */
export function forgetPassedBeats(): void {
  passed.clear();
}

/** Tell the server the person moved past `beat`. Never waited on, never retried. */
function record(userId: string, beat: FirstRunBeat): void {
  passedBy(userId).add(beat);
  // `keepalive`: a reload or a closed tab straight after the click would
  // otherwise cancel the request, and the welcome would be shown again.
  const sent = apiClient.post(FIRST_RUN_ROUTE, { body: { beat }, options: { keepalive: true } });
  sent.catch((caught: unknown) => {
    // The person has moved on; nothing here should hold them. A beat that did
    // not land is replayed once on their next entry, which is the remedy.
    logger.warn('First-run beat did not land', { beat, error: String(caught) });
  });
}

/**
 * The first-run sequence: the Invitation, then the Heart Behind Lelanea (t-103,
 * t-205, t-206, §3.9). Renders over the conversation on `/app` until every beat
 * is behind the person, then renders `children`: the discovery questions
 * (t-104), or nothing, which leaves the conversation.
 *
 * `steps` is only what is still to come. The server worked that out from the
 * onboarding node's ledger, so a reload resumes at the first beat not yet
 * moved past, and a finished sequence is never rendered at all.
 *
 * ## Focus follows the step
 *
 * A step replaces the one before it in place, so a keyboard or screen-reader
 * user would otherwise be left on a button that no longer exists. The new
 * step's heading takes focus, and the page goes back to its top: every stage
 * ends on its button, so it was left at the bottom. Not on the first render:
 * nothing has moved yet.
 */
export function FirstRun({
  userId,
  steps: fromServer,
  children,
}: {
  userId: string;
  steps: readonly FirstRunStep[];
  /** What follows the last beat: the discovery questions (t-104). */
  children?: React.ReactNode;
}) {
  // Fixed for this mount: filtering on every render would shift the list
  // under `index` as each beat is passed.
  const [steps] = React.useState(() =>
    fromServer.filter((step) => !passedBy(userId).has(step.beat))
  );
  const [index, setIndex] = React.useState(0);
  const screen = React.useRef<HTMLDivElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  // Each step ends on its button, and a first visit is when the cookie banner
  // is most likely still up over the bottom of the page (t-117).
  const clearance = useConsentBannerClearance();

  React.useEffect(() => {
    if (index > 0) heading.current?.focus({ preventScroll: true });
  }, [index]);

  const step = steps[index];
  if (!step) return <>{children}</>;

  const next = (): void => {
    record(userId, step.beat);
    // Before the step goes, so what follows the last one starts at its top too.
    screen.current?.scrollIntoView({ block: 'start' });
    setIndex((i) => i + 1);
  };

  return (
    <StageScreen
      ref={screen}
      style={clearance > 0 ? { paddingBottom: clearance } : undefined}
      data-testid="first-run"
    >
      {step.beat === 'initiation' ? (
        // The first step there can be, so focus never moves to it.
        <Invitation
          content={step.invitation}
          onBegin={next}
          data-testid={`first-run-${step.beat}`}
        />
      ) : (
        <Heart
          content={step.heart}
          onBegin={next}
          headingRef={heading}
          data-testid={`first-run-${step.beat}`}
        />
      )}
    </StageScreen>
  );
}
