'use client';

import * as React from 'react';
import Link from 'next/link';
import { z } from 'zod';

import { BeginJourney } from '@/components/app/onboarding/begin-journey';
import {
  AnswersPrivacy,
  QuietButton,
  REFLECTION_COPY,
  Reflection,
  SelfInquiryIntro,
  type DiscoveryQuestionProps,
  type SelfInquiryContent,
} from '@/components/app/onboarding/self-inquiry';
import { StageButton, StagePanel, StageScreen } from '@/components/app/onboarding/stage';
import {
  forgetReflections,
  keepReflections,
  useUnfinished,
} from '@/components/app/onboarding/use-reflection';
import { useOnboardingFinished } from '@/components/app/shell/use-shell-layout';
import { useConsentBannerClearance } from '@/components/app/ui/consent-clearance';
import { Eyebrow } from '@/components/app/ui/eyebrow';
import { apiClient } from '@/lib/api/client';
import {
  discoveryPosition,
  placeInSet,
  type DiscoveryAnswer,
  type ReflectionDraft,
  type SaveReflectionDraft,
} from '@/lib/app/onboarding/discovery';
import { logger } from '@/lib/logging';
import { cn } from '@/lib/utils';

/** What an answer's response says, as far as the surface reads it. */
const savedSchema = z.object({ version: z.number().int() });

/** The API every answer, skip and leave goes through. */
export const DISCOVERY_ROUTE = '/api/v1/app/onboarding/discovery';

/**
 * The build's words around her questions that are not the page's own: the offer
 * on a return, and the list in the module's area. No counts typed in, so a
 * question added or removed never leaves a sentence saying how many there are.
 */
export const DISCOVERY_COPY = {
  offer: 'When you’re ready, here is the next question.',
  answerIt: 'Answer it',
  notNow: 'Not now',
  answered: 'answered',
  skipped: 'skipped',
  notYet: 'not yet',
  unfinished: 'unfinished',
  changing: 'answered, change unfinished',
  allBehind:
    'Every question has been answered. You can go back to any of them to change what you wrote.',
  skippedWaiting: 'Some questions are waiting for you, whenever you want to come back to them.',
  listLabel: 'The discovery questions',
  goTo: (module: string) => `Go to ${module}`,
} as const;

/**
 * - `first`: the first sitting, straight after the reads on `/app`. The
 *   headings and the preamble, once, and the questions in turn. Also
 *   a return to `/app` when the set does not allow partial completion, then
 *   with no preamble.
 * - `offer`: a later return to `/app`. The next question is offered, not
 *   asked, and "Not now" leaves the conversation.
 * - `module`: the module's own area. Every question, with where each stands;
 *   any can be answered, revised, or picked up after a skip. Once none is
 *   left unasked, it opens the first one still waiting after a skip.
 */
export type DiscoveryVariant = 'first' | 'offer' | 'module';

export interface DiscoveryProps {
  userId: string;
  variant: DiscoveryVariant;
  /** The screen's own words, from the page editor. */
  content: SelfInquiryContent;
  /** `null` once the person has started: the preamble has done its job. */
  preamble: string | null;
  questions: readonly DiscoveryQuestionProps[];
  answers: Readonly<Record<string, DiscoveryAnswer>>;
  /** The slot version of each answer in `answers`, by question id. */
  versions: Readonly<Record<string, number>>;
  /** What the person has written and not finished, by question id (t-208). */
  drafts: Readonly<Record<string, ReflectionDraft>>;
  skipped: readonly string[];
  /** The set allows partial completion: a question can be skipped, the set left. */
  partial: boolean;
  /** The area of the module that asks them, and its name. */
  moduleHref: string;
  moduleName: string;
  /** The person has begun the journey: no "Begin the journey" step (t-106). */
  handedOff: boolean;
}

/**
 * What the person has done on this page, per person, since it loaded.
 *
 * The server's output is the state when it rendered, and a Back navigation
 * restores it from the router's cache. So a remount would ask again a
 * question just answered, or offer again what was just declined, the way
 * t-103's stepper restarted (`first-run.tsx`). Held at module scope, which
 * lives until the app is next loaded (a reload, or a new visit), and laid
 * over what the server said. A load clears it and reads the server again,
 * which by then has every write.
 *
 * An answer saved here is laid over the server's only while it is the newer
 * version: one revised since on another device wins, so it is never hidden,
 * nor written back over, by the older words.
 */
interface PageLocal {
  answers: Record<string, { answer: DiscoveryAnswer; version: number }>;
  skipped: Set<string>;
  /**
   * Left, or declined the offer: `/app` asks nothing more until the app is
   * next loaded, so moving between `/app` and the modules does not ask again.
   */
  away: boolean;
  /** Began the journey here: the step is not offered again on a Back navigation. */
  begun: boolean;
}
const local = new Map<string, PageLocal>();

function localFor(userId: string): PageLocal {
  let entry = local.get(userId);
  if (!entry) {
    entry = { answers: {}, skipped: new Set(), away: false, begun: false };
    local.set(userId, entry);
  }
  return entry;
}

/** For tests: forget what this page has done. */
export function forgetDiscoveryPage(): void {
  local.clear();
  forgetReflections();
}

/**
 * The discovery questions (§3.9, f-onboarding t-104): asked on `/app` after
 * the reads, offered there on a return, and kept in the module's own area. On
 * `/app` it is stage 3 of the introduction (f-introduction t-207).
 *
 * Every answer is posted and waited on, because it is the person's words: a
 * save that fails says so and keeps the text. A skip is posted and not waited
 * on, as the first run's beats are; one that does not land is offered again
 * on the next visit, which is the remedy.
 *
 * ## Back
 *
 * Back opens the question before in the set, with what is saved for it. Saving
 * there, or "Go to where I left off", returns to the first question still ahead.
 * What was typed and not finished is kept on the server as it is written
 * (`use-reflection.ts`), so neither going back nor closing the page loses it.
 *
 * ## Unfinished words are not an answer
 *
 * They change nothing here: not the place, not what is next, not what is said to
 * be answered. "Save and return later" leaves them as they are, so the question
 * is still the one offered on the return.
 *
 * ## Focus follows the question
 *
 * A question replaces the one before it in place, so its heading takes focus
 * when the person moves on, and not on the first render.
 */
export function Discovery({
  userId,
  variant,
  content,
  preamble,
  questions,
  answers: fromServer,
  versions,
  drafts,
  skipped: skippedOnServer,
  partial,
  moduleHref,
  moduleName,
  handedOff,
}: DiscoveryProps) {
  const [answers, setAnswers] = React.useState<Record<string, DiscoveryAnswer>>(() => {
    const merged = { ...fromServer };
    for (const [id, saved] of Object.entries(localFor(userId).answers)) {
      const onServer = versions[id];
      if (onServer === undefined || saved.version > onServer) merged[id] = saved.answer;
    }
    return merged;
  });
  const [skipped, setSkipped] = React.useState<ReadonlySet<string>>(
    () => new Set([...skippedOnServer, ...localFor(userId).skipped])
  );
  const [away, setAway] = React.useState(() => variant !== 'module' && localFor(userId).away);
  /** Pressed "Save and return later" here, which holds even when that finished the set. */
  const [left, setLeft] = React.useState(false);
  const [offerTaken, setOfferTaken] = React.useState(false);
  const begun = handedOff || localFor(userId).begun;
  /** The question the person chose to open: from the list, or with Back. */
  const [chosen, setChosen] = React.useState<string | null>(null);
  /** The person has moved past a question here: the preamble has done its job. */
  const [movedOn, setMovedOn] = React.useState(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const moved = React.useRef(false);
  const unfinished = useUnfinished(userId, questions, drafts);
  const clearance = useConsentBannerClearance();

  const position = discoveryPosition(questions, new Set(Object.keys(answers)), skipped);
  // On `/app` the set ends at the last unasked question; in the module's own
  // area the skipped ones are offered again, first to last.
  const resumeId = position.next ?? (variant === 'module' ? (position.skipped[0] ?? null) : null);
  const currentId = chosen ?? resumeId;
  const current = questions.find((q) => q.id === currentId) ?? null;

  // Every question answered or skipped: the conversation beside them moves on
  // from the onboarding seat to the facilitator's (t-105). Also on a mount
  // that is already finished, which is where the server's seat would be too.
  const onboardingFinished = useOnboardingFinished();
  React.useEffect(() => {
    if (position.finished) onboardingFinished();
  }, [position.finished, onboardingFinished]);

  React.useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: 'start' });
  }, [currentId, offerTaken]);

  const goAway = (): void => {
    localFor(userId).away = true;
    setAway(true);
  };

  const open = (id: string | null): void => {
    moved.current = true;
    setMovedOn(true);
    setChosen(id);
  };

  const save = async (
    question: DiscoveryQuestionProps,
    answer: DiscoveryAnswer,
    read: SaveReflectionDraft['read']
  ): Promise<void> => {
    const saved = await apiClient.post<unknown>(DISCOVERY_ROUTE, {
      body: {
        action: 'answer',
        questionId: question.id,
        answer: answer.words,
        ...(answer.branch ? { branch: answer.branch } : {}),
        userId,
        read,
      },
    });
    // A response without a version still saved: 0 lets the server's copy win.
    const parsed = savedSchema.safeParse(saved);
    localFor(userId).answers[question.id] = {
      answer,
      version: parsed.success ? parsed.data.version : 0,
    };
    setAnswers((prev) => ({ ...prev, [question.id]: answer }));
  };

  const onSkip = (question: DiscoveryQuestionProps): void => {
    localFor(userId).skipped.add(question.id);
    setSkipped((prev) => new Set([...prev, question.id]));
    open(null);
    apiClient
      .post(DISCOVERY_ROUTE, { body: { action: 'skip', questionId: question.id } })
      .catch((caught: unknown) => {
        logger.warn('Discovery skip did not land', {
          questionId: question.id,
          error: String(caught),
        });
      });
  };

  // Every question answered or skipped, and the journey not yet begun: the
  // hand-off into Values is offered (t-106).
  // A skip is posted without waiting, so the server may not have one this
  // page counts (still in flight, or it failed). Beginning is judged on the
  // server's state, so those are sent again, and waited on, first. Recording a
  // skip twice is the same as once. A failure is left to the begin route,
  // which then says not yet, and the step can be pressed again.
  const resendSkips = async (): Promise<void> => {
    const onServer = new Set(skippedOnServer);
    const unsent = [...skipped].filter((id) => !onServer.has(id) && !answers[id]);
    await Promise.allSettled(
      unsent.map((questionId) =>
        apiClient.post(DISCOVERY_ROUTE, { body: { action: 'skip', questionId } })
      )
    );
  };

  const beginStep =
    position.finished && !begun ? (
      <BeginJourney
        waiting={position.skipped.length > 0}
        moduleName={moduleName}
        block={variant !== 'module'}
        beforeBegin={resendSkips}
        onBegun={() => {
          localFor(userId).begun = true;
        }}
      />
    ) : null;

  // "Save and return later" is a promise about everything typed here, not only
  // the question on screen: Back may have left words waiting on another. They are
  // kept as they are, unfinished, and none becomes an answer.
  const keepAll = async (): Promise<string | null> => {
    const notKept = await keepReflections(
      userId,
      questions.map((q) => q.id)
    );
    const question = questions.find((q) => q.id === notKept?.questionId);
    if (!notKept || !question) return null;
    if (notKept.why === 'moved') {
      // The choice is on its own question, so that is where they are taken.
      if (question.id !== currentId) open(question.id);
      return REFLECTION_COPY.chooseFirst;
    }
    return notKept.why === 'failed'
      ? REFLECTION_COPY.notLeft(question.number)
      : REFLECTION_COPY[notKept.why];
  };

  const onLeave = (): void => {
    setLeft(true);
    goAway();
    apiClient.post(DISCOVERY_ROUTE, { body: { action: 'leave' } }).catch((caught: unknown) => {
      logger.warn('Discovery leave did not land', { error: String(caught) });
    });
  };

  // Said before the first answer wherever that is given, and always in the
  // module's own area.
  const nothingAnswered = Object.keys(answers).length === 0;

  const place = current ? placeInSet(questions, current.id) : null;
  const previous = place?.previous ?? null;
  const answered = current !== null && answers[current.id] !== undefined;
  const reflection =
    current && place ? (
      <Reflection
        key={current.id}
        userId={userId}
        question={current}
        saved={answers[current.id]}
        stored={drafts[current.id]}
        keeps
        place={place}
        content={content}
        headingRef={heading}
        moduleName={moduleName}
        saveLabel={variant === 'module' && answered ? REFLECTION_COPY.saveRevision : undefined}
        onSave={(answer, read) => save(current, answer, read)}
        onSaved={() => open(null)}
        onBack={previous === null ? undefined : () => open(previous)}
        onSkip={
          !partial || current.core || answered || skipped.has(current.id)
            ? undefined
            : () => onSkip(current)
        }
        onBeforeLeave={keepAll}
        onLeave={partial && variant !== 'module' ? onLeave : undefined}
        onReturnToPlace={
          resumeId !== null && resumeId !== current.id ? () => open(null) : undefined
        }
      />
    ) : null;

  if (variant === 'module') {
    return (
      <div className="flex max-w-[42rem] flex-col gap-8" data-testid="discovery-module">
        {beginStep}
        {nothingAnswered ? <AnswersPrivacy content={content} /> : null}
        {reflection ?? (
          <p className="text-foreground max-w-prose leading-[1.65]" data-testid="discovery-done">
            {DISCOVERY_COPY.allBehind}
          </p>
        )}
        <QuestionList
          questions={questions}
          answers={answers}
          skipped={skipped}
          unfinished={unfinished}
          currentId={currentId}
          onChoose={open}
        />
        {nothingAnswered ? null : <AnswersPrivacy content={content} />}
      </div>
    );
  }

  // On `/app`, the set ends when every question is answered or skipped. The
  // skipped ones wait in the module's area; they are not pushed here again.
  // What is left is the step into the journey, until it is taken.
  if (!current && !beginStep) return null;
  if (left || (current && away)) return null;

  const offering = variant === 'offer' && !offerTaken;
  const introducing = variant === 'first' && preamble !== null && !movedOn;

  return (
    <StageScreen
      style={clearance > 0 ? { paddingBottom: clearance } : undefined}
      data-testid={`discovery-${variant}`}
    >
      <StagePanel stage="self_inquiry" wordmark="start">
        {current && introducing ? <SelfInquiryIntro content={content} preamble={preamble} /> : null}
        {current && !offering && nothingAnswered ? (
          <AnswersPrivacy content={content} className={introducing ? 'mt-6' : 'mt-10'} />
        ) : null}
        {current && introducing ? (
          <hr className="my-8 border-0 border-t border-[var(--color-divider)]" />
        ) : null}
        <div className={cn(!(current && introducing) && 'mt-10')}>
          {!current ? (
            beginStep
          ) : offering ? (
            <section className="flex flex-col gap-5" data-testid="discovery-offer-card">
              <Eyebrow as="p">{content.words.section_name}</Eyebrow>
              <p className="text-foreground">{DISCOVERY_COPY.offer}</p>
              <p className="brand-display text-2xl leading-[1.3] whitespace-pre-line text-[var(--color-heading)]">
                {current.text}
              </p>
              <StageButton
                className="mt-3"
                onClick={() => {
                  moved.current = true;
                  setOfferTaken(true);
                }}
              >
                {DISCOVERY_COPY.answerIt}
              </StageButton>
              <div className="flex flex-wrap items-center justify-between gap-x-6">
                <QuietButton onClick={goAway}>{DISCOVERY_COPY.notNow}</QuietButton>
                <Link
                  href={moduleHref}
                  className="text-muted-foreground inline-flex min-h-11 items-center text-[15px] underline decoration-1 underline-offset-4"
                >
                  {DISCOVERY_COPY.goTo(moduleName)}
                </Link>
              </div>
            </section>
          ) : (
            reflection
          )}
        </div>
      </StagePanel>
    </StageScreen>
  );
}

/** Every question in the set with where it stands, each a way back to it. */
function QuestionList({
  questions,
  answers,
  skipped,
  unfinished,
  currentId,
  onChoose,
}: {
  questions: readonly DiscoveryQuestionProps[];
  answers: Readonly<Record<string, DiscoveryAnswer>>;
  skipped: ReadonlySet<string>;
  unfinished: ReadonlySet<string>;
  currentId: string | null;
  onChoose: (id: string) => void;
}) {
  const waiting = questions.some((q) => skipped.has(q.id) && !answers[q.id]);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-foreground text-[15px] font-medium">{DISCOVERY_COPY.listLabel}</h2>
      {waiting ? (
        <p className="text-muted-foreground text-[14px]">{DISCOVERY_COPY.skippedWaiting}</p>
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-1 p-0" aria-label={DISCOVERY_COPY.listLabel}>
        {questions.map((q) => {
          const status = answers[q.id]
            ? unfinished.has(q.id)
              ? DISCOVERY_COPY.changing
              : DISCOVERY_COPY.answered
            : unfinished.has(q.id)
              ? DISCOVERY_COPY.unfinished
              : skipped.has(q.id)
                ? DISCOVERY_COPY.skipped
                : DISCOVERY_COPY.notYet;
          return (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => onChoose(q.id)}
                aria-current={q.id === currentId ? 'step' : undefined}
                className={cn(
                  'flex w-full items-baseline gap-3 rounded-md px-3 py-2 text-left text-[14px]',
                  'hover:bg-[var(--color-pill)] focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]',
                  q.id === currentId && 'bg-[var(--color-pill)]'
                )}
              >
                <span className="text-muted-foreground w-6 flex-none tabular-nums">{q.number}</span>
                <span className="text-foreground line-clamp-2 flex-1">{q.text}</span>
                <span className="text-muted-foreground flex-none text-[12.5px]">{status}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
