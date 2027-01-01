'use client';

import { ArrowRight, Bookmark } from 'lucide-react';
import * as React from 'react';

import { PageText } from '@/components/app/content/page-text';
import { StageButton } from '@/components/app/onboarding/stage';
import { useReflection, type UseReflection } from '@/components/app/onboarding/use-reflection';
import { Banner } from '@/components/app/ui/banner';
import { FieldHelp } from '@/components/ui/field-help';
import { APIClientError } from '@/lib/api/client';
import { GATE_FALLBACK_LOCATION } from '@/lib/app/gateway/gate-codes';
import type { PageWords } from '@/lib/app/content/page-definitions';
import {
  BRANCH_LABEL,
  MAX_ANSWER_LENGTH,
  wordCount,
  type DiscoveryAnswer,
  type ReflectionDraft,
  type SaveReflectionDraft,
} from '@/lib/app/onboarding/discovery';
import { logger } from '@/lib/logging';
import { cn } from '@/lib/utils';

/**
 * The parts of stage 3, the Beginning of Self-Inquiry (f-introduction t-207):
 * its headings, what is said about how answers are kept, and one question with
 * its reflection. `discovery.tsx` decides which question is asked and what
 * saving does; the page editor's preview draws the same parts with nothing to
 * call.
 */

/** The page editor's mark for each field's element. Empty for a member. */
export type SelfInquiryMarks = Partial<
  Record<keyof PageWords<'self_inquiry'>, React.HTMLAttributes<HTMLElement>>
>;

/** The screen's words, read on the server, and the editor's marks on them. */
export interface SelfInquiryContent {
  words: PageWords<'self_inquiry'>;
  marks: SelfInquiryMarks;
  /** `words.privacy`, by paragraph. The preview keeps an empty one, to type in. */
  privacy: readonly string[];
}

/** The build's words around a reflection that are not the page's: controls and faults. */
export const REFLECTION_COPY = {
  saveRevision: 'Save',
  yes: 'Yes',
  no: 'No',
  yesOrNo: 'Your answer',
  helpLabel: 'About your reflection',
  help: (module: string) =>
    `There is no right length and no right answer: write what is true for you now. You can come back and change it any time in ${module}, on the map.`,
  notSaved: 'Not saved.',
  saveFailed: 'Your answer did not save. It is still here, so you can try again.',
  emptied:
    'An answer cannot be saved empty, so the one you wrote before is still kept. You can remove it in Lelanea’s notes.',
  restored: 'You wrote this earlier and have not finished it yet.',
  keeping: 'Saving…',
  kept: 'Saved, to finish whenever you like.',
  notKept: 'Not saved yet. Your words are still here, and saving will be tried again.',
  refused:
    'Not saved, and trying again will not help. Copy your words somewhere safe, then reload this page.',
  terms: 'Not saved yet: there are new terms to agree to first.',
  openTerms: 'Open them in a new tab',
  termsAfter: 'Your words here are saved once you have.',
  chooseFirst: 'Choose which words to go on with first.',
  /** Said once to a screen reader, not at every pause. */
  keptAsYouWrite: 'Your words are being saved as you write.',
  notLeft: (question: number) =>
    `What you wrote for question ${String(question).padStart(2, '0')} is not saved yet, so you have not left. Your words are still here. Try again in a moment.`,
  moved:
    'You have written here since, on another device or in another tab. Nothing has been written over. Choose which to go on with.',
  movedLabel: 'What you wrote there',
  keepHere: 'Keep what is here',
  takeOther: 'Use what is there',
  returnToPlace: 'Go to where I left off',
  question: (number: number) => `Question ${String(number).padStart(2, '0')}`,
  place: (place: number, of: number) => `${place} of ${of}`,
  words: (count: number) => (count === 1 ? '1 word' : `${count} words`),
} as const;

const QUIET_LINK = cn(
  'text-muted-foreground inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-[15px]',
  'underline decoration-1 underline-offset-4 hover:text-[var(--color-heading)]',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid',
  'focus-visible:outline-[var(--color-ring)] disabled:pointer-events-none disabled:opacity-50'
);

const SMALL_CAPS =
  'text-[0.75rem] leading-snug font-medium tracking-[0.16em] uppercase text-[var(--color-secondary-ink)]';

/** A control that never looks like the main button. */
export function QuietButton({ className, ...props }: React.ComponentPropsWithoutRef<'button'>) {
  return <button type="button" className={cn(QUIET_LINK, className)} {...props} />;
}

/** The stage's headings and Lelañea's preamble: once, before the first question. */
export function SelfInquiryIntro({
  content: { words, marks },
  preamble,
  preambleProps,
}: {
  content: SelfInquiryContent;
  preamble: string;
  preambleProps?: React.HTMLAttributes<HTMLElement>;
}) {
  return (
    <header className="mt-10 flex flex-col gap-4 text-center sm:mt-14">
      <p className={SMALL_CAPS} {...marks.eyebrow}>
        {words.eyebrow}
      </p>
      <h1
        className="brand-display text-4xl text-balance text-[var(--color-heading)] sm:text-6xl"
        {...marks.headline}
      >
        {words.headline}
      </h1>
      <p
        className="brand-display text-xl text-balance text-[var(--color-secondary-ink)] italic"
        {...marks.opening_question}
      >
        {words.opening_question}
      </p>
      <div
        className={cn(
          'mt-5 flex flex-col gap-4 rounded-lg px-5 py-6 sm:px-8',
          'border border-[var(--color-card-border)] bg-[var(--color-popover)] shadow-[var(--shadow-rest)]'
        )}
      >
        <p className="leading-[1.7] whitespace-pre-line" {...preambleProps}>
          {preamble}
        </p>
        <p className="text-[15px] text-[var(--color-detail-ink)]" {...marks.return_note}>
          {words.return_note}
        </p>
      </div>
    </header>
  );
}

/** How answers are kept and used. Every claim in it is matched to code in `onboarding.md`. */
export function AnswersPrivacy({
  content: { marks, privacy },
  className,
}: {
  content: SelfInquiryContent;
  className?: string;
}) {
  return (
    <section
      aria-label="How your answers are kept and used"
      className={cn('text-muted-foreground flex flex-col gap-3 text-sm leading-[1.65]', className)}
    >
      {privacy.map((paragraph, index) => (
        <p key={index} {...marks.privacy}>
          <PageText text={paragraph} />
        </p>
      ))}
    </section>
  );
}

/** One question as the surface shows it: only what it needs, all serialisable. */
export interface DiscoveryQuestionProps {
  id: string;
  number: number;
  text: string;
  hint?: string;
  followUp?: { ifYes: string; ifNo: string };
  /** Always asked: there is no way past it but an answer. */
  core: boolean;
}

/**
 * How the words on screen stand with the server, in one quiet line. "Saved" is
 * only ever said when the server has them. A screen reader hears that saving has
 * begun, and when it stops working or starts again, never each pause.
 */
function KeepLine({
  reflection: { status, restored, unfinished, kept },
}: {
  reflection: UseReflection;
}) {
  const problem =
    status === 'failed'
      ? REFLECTION_COPY.notKept
      : status === 'refused' || status === 'terms'
        ? REFLECTION_COPY[status]
        : null;
  const line =
    problem !== null
      ? problem
      : status === 'saving'
        ? REFLECTION_COPY.keeping
        : status === 'saved'
          ? REFLECTION_COPY.kept
          : restored && unfinished && status === 'idle'
            ? REFLECTION_COPY.restored
            : null;
  const spoken = problem ?? (kept ? REFLECTION_COPY.keptAsYouWrite : null);
  return (
    <>
      <p
        className="text-muted-foreground min-h-5 text-sm"
        // The restored line is read in place. The rest are spoken below.
        aria-hidden={line === REFLECTION_COPY.restored ? undefined : true}
        data-testid="reflection-kept"
      >
        {line}
      </p>
      <p role="status" className="sr-only">
        {spoken}
      </p>
      {status === 'terms' ? (
        <p className="text-muted-foreground text-sm">
          <a href={GATE_FALLBACK_LOCATION} target="_blank" rel="noreferrer" className={QUIET_LINK}>
            {REFLECTION_COPY.openTerms}
          </a>{' '}
          {REFLECTION_COPY.termsAfter}
        </p>
      ) : null}
    </>
  );
}

/** Another device saved since: both versions, and the person's choice of them. */
function MovedElsewhere({
  other,
  disabled,
  onChoose,
}: {
  other: ReflectionDraft;
  /** An answer is on its way: it carries what is here, so it is too late to choose. */
  disabled: boolean;
  onChoose: UseReflection['choose'];
}) {
  return (
    <div className="flex flex-col gap-3">
      <Banner tone="warning">{REFLECTION_COPY.moved}</Banner>
      <section
        aria-label={REFLECTION_COPY.movedLabel}
        className="flex flex-col gap-2 rounded-lg border border-[var(--color-card-border)] p-4"
      >
        <h3 className="text-foreground text-[15px] font-medium">{REFLECTION_COPY.movedLabel}</h3>
        <p className="leading-[1.7] whitespace-pre-line">
          {other.branch ? `${BRANCH_LABEL[other.branch]}. ` : null}
          {other.words}
        </p>
      </section>
      <div className="flex flex-wrap gap-x-6">
        <QuietButton disabled={disabled} onClick={() => onChoose('here')}>
          {REFLECTION_COPY.keepHere}
        </QuietButton>
        <QuietButton disabled={disabled} onClick={() => onChoose('there')}>
          {REFLECTION_COPY.takeOther}
        </QuietButton>
      </div>
    </div>
  );
}

/** Past this many characters a question is set smaller, so it still reads as one thing. */
const LONG_QUESTION = 90;

/**
 * One question, asked: its number and place in the set, its words and hint, the
 * yes or no where it branches, and the reflection.
 *
 * The words are kept unfinished as they are written (`use-reflection.ts`), and
 * become the answer only on the main button. `onSave` rejects when that did not
 * land. The words are the person's, so they stay in the box and the refusal is
 * said. Each way on is offered only when the caller gives it one.
 */
export function Reflection({
  userId,
  question,
  questionProps,
  saved,
  stored,
  keeps,
  place,
  content: { words: copy, marks },
  headingRef,
  moduleName,
  saveLabel,
  onSave,
  onSaved,
  onBack,
  onSkip,
  onBeforeLeave,
  onLeave,
  onReturnToPlace,
}: {
  userId: string;
  question: DiscoveryQuestionProps;
  /** Spread on the question's words, for the page editor. */
  questionProps?: React.HTMLAttributes<HTMLElement>;
  /** The answer as it is saved now. */
  saved: DiscoveryAnswer | undefined;
  /** What was left unfinished, as the page was drawn. */
  stored?: ReflectionDraft;
  /** Keep the words as they are written. Off in the page editor's preview. */
  keeps: boolean;
  place: { place: number; of: number };
  content: SelfInquiryContent;
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
  moduleName: string;
  /** Said on the button in place of the page's own, where saving does not go on. */
  saveLabel?: string;
  /** `read`: the unfinished saves this answer finishes. */
  onSave: (answer: DiscoveryAnswer, read: SaveReflectionDraft['read']) => Promise<void>;
  /** The answer landed and the person is going on, not leaving. */
  onSaved?: () => void;
  onBack?: () => void;
  onSkip?: () => void;
  /**
   * Keep everything typed, on any question, before leaving. Resolves to why the
   * person cannot leave yet, or `null` when they can.
   */
  onBeforeLeave?: () => Promise<string | null>;
  onLeave?: () => void;
  onReturnToPlace?: () => void;
}) {
  const reflection = useReflection({ userId, questionId: question.id, saved, stored, keeps });
  const { words, branch } = reflection;
  const [saving, setSaving] = React.useState(false);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const baseId = React.useId();
  const hintId = `${baseId}-hint`;
  const boxId = `${baseId}-answer`;
  const noLengthId = `${baseId}-length`;

  const followUp = question.followUp;
  const prompt = followUp && branch ? (branch === 'yes' ? followUp.ifYes : followUp.ifNo) : null;
  const ready = words.trim().length > 0 && (!followUp || branch !== undefined);

  /**
   * Leave with the words kept as they are, unfinished: they do not become an
   * answer. Only once the server has them, on this question and any other.
   */
  const leave = async (): Promise<void> => {
    // Emptying a saved answer is asking for it to go. Leaving would keep it silently.
    if (saved && words.trim() === '') {
      setRefusal(REFLECTION_COPY.emptied);
      return;
    }
    setSaving(true);
    setRefusal(null);
    const notYet = (await onBeforeLeave?.()) ?? null;
    setSaving(false);
    if (notYet === null) onLeave?.();
    else setRefusal(notYet);
  };

  /** Make this the answer, then go on. A failure is said, and the words stay. */
  const save = async (): Promise<void> => {
    const answer = { words: words.trim(), ...(followUp && branch ? { branch } : {}) };
    setSaving(true);
    setRefusal(null);
    try {
      await onSave(answer, await reflection.hold());
      reflection.release(answer);
      onSaved?.();
    } catch (caught) {
      reflection.release();
      logger.warn('Discovery answer did not save', {
        questionId: question.id,
        error: String(caught),
      });
      setRefusal(
        caught instanceof APIClientError && caught.status === 400
          ? caught.message
          : REFLECTION_COPY.saveFailed
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-6"
      data-testid={`discovery-question-${question.id}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !saving) void save();
      }}
    >
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <p className={SMALL_CAPS}>{REFLECTION_COPY.question(question.number)}</p>
          <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <Bookmark size={15} strokeWidth={1.6} aria-hidden="true" className="flex-none" />
            <span {...marks.section_name}>{copy.section_name}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="h-0.5 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]"
          >
            <span
              data-testid="discovery-progress"
              className="block h-full bg-[var(--color-accent-ink)]"
              style={{ width: `${(place.place / place.of) * 100}%` }}
            />
          </span>
          <p className="text-muted-foreground text-[13px] tabular-nums">
            {REFLECTION_COPY.place(place.place, place.of)}
          </p>
        </div>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className={cn(
            'brand-display mt-3 scroll-mt-28 leading-[1.3] whitespace-pre-line text-[var(--color-heading)] outline-none',
            question.text.length > LONG_QUESTION
              ? 'text-2xl sm:text-[1.75rem]'
              : 'text-3xl sm:text-4xl sm:leading-[1.25]'
          )}
          {...questionProps}
        >
          {question.text}
        </h2>
        {question.hint ? (
          <p
            id={hintId}
            className="text-muted-foreground text-base leading-[1.65] whitespace-pre-line"
          >
            {question.hint}
          </p>
        ) : null}
      </header>

      {followUp ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-foreground mb-1 text-[15px] font-medium">
            {REFLECTION_COPY.yesOrNo}
          </legend>
          <div className="flex gap-5">
            {(['yes', 'no'] as const).map((option) => (
              <label key={option} className="flex min-h-11 items-center gap-2 text-base">
                <input
                  type="radio"
                  className="accent-[var(--color-primary)]"
                  name={`${baseId}-branch`}
                  value={option}
                  checked={branch === option}
                  disabled={saving}
                  onChange={() => reflection.change({ branch: option })}
                />
                {option === 'yes' ? REFLECTION_COPY.yes : REFLECTION_COPY.no}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {!followUp || prompt ? (
        <div className="flex flex-col gap-2.5">
          <span className="flex items-center gap-2">
            <label htmlFor={boxId} className="text-foreground text-[15px] font-medium">
              {prompt ?? <span {...marks.reflection_label}>{copy.reflection_label}</span>}
            </label>
            <FieldHelp ariaLabel={REFLECTION_COPY.helpLabel} title={REFLECTION_COPY.helpLabel}>
              {REFLECTION_COPY.help(moduleName)}
            </FieldHelp>
          </span>
          <textarea
            id={boxId}
            value={words}
            readOnly={saving}
            maxLength={MAX_ANSWER_LENGTH}
            placeholder={copy.placeholder}
            aria-describedby={cn(question.hint && hintId, noLengthId)}
            onChange={(event) => reflection.change({ words: event.currentTarget.value })}
            className={cn(
              'text-foreground block field-sizing-content min-h-56 w-full resize-y rounded-lg border p-4',
              'border-[var(--color-input)] bg-[var(--color-popover)] text-base leading-[1.7]',
              'placeholder:text-muted-foreground placeholder:italic',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid',
              'focus-visible:outline-[var(--color-ring)]'
            )}
          />
          <div className="text-muted-foreground flex flex-wrap justify-between gap-x-4 text-sm">
            <p id={noLengthId} {...marks.no_length}>
              {copy.no_length}
            </p>
            <p className="tabular-nums">{REFLECTION_COPY.words(wordCount(words))}</p>
          </div>
        </div>
      ) : null}

      {reflection.other ? (
        <MovedElsewhere other={reflection.other} disabled={saving} onChoose={reflection.choose} />
      ) : (
        <KeepLine reflection={reflection} />
      )}

      {refusal ? (
        <Banner tone="error" lead={REFLECTION_COPY.notSaved}>
          {refusal}
        </Banner>
      ) : null}

      <div className="flex flex-col gap-3">
        <StageButton type="submit" disabled={!ready || saving}>
          {saveLabel ?? <span {...marks.button}>{copy.button}</span>}
          <ArrowRight aria-hidden="true" />
        </StageButton>
        {onLeave ? (
          <QuietButton className="self-center" disabled={saving} onClick={() => void leave()}>
            <Bookmark size={16} strokeWidth={1.6} aria-hidden="true" className="flex-none" />
            <span {...marks.return_later}>{copy.return_later}</span>
          </QuietButton>
        ) : null}
        <div className="flex flex-wrap justify-between gap-x-6">
          {onBack ? (
            <QuietButton disabled={saving} onClick={onBack}>
              <span {...marks.back}>{copy.back}</span>
            </QuietButton>
          ) : null}
          {onSkip ? (
            <QuietButton className="ml-auto" disabled={saving} onClick={onSkip}>
              <span {...marks.skip}>{copy.skip}</span>
            </QuietButton>
          ) : null}
          {onReturnToPlace ? (
            <QuietButton className="ml-auto" disabled={saving} onClick={onReturnToPlace}>
              {REFLECTION_COPY.returnToPlace}
            </QuietButton>
          ) : null}
        </div>
      </div>
    </form>
  );
}
