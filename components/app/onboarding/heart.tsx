'use client';

import { ArrowRight, ChevronRight, Compass, Network, UserRound } from 'lucide-react';
import * as React from 'react';

import { ReadingView, type ReadingPiece } from '@/components/app/onboarding/reading-view';
import { StageButton, StagePanel } from '@/components/app/onboarding/stage';
import { useOpenPiece } from '@/components/app/onboarding/use-open-piece';
import type { PageWords } from '@/lib/app/content/page-definitions';
import { ONBOARDING_READS, type OnboardingRead } from '@/lib/app/onboarding/first-run';
import { CARD_WORDS, LEGAL_PIECES, LEGAL_WORDS, type HeartPiece } from '@/lib/app/onboarding/heart';
import { cn } from '@/lib/utils';

/** Everything the stage shows, read and rendered on the server. */
export interface HeartContent {
  words: PageWords<'heart'>;
  /** The page editor's mark for each field's element. Empty for a member. */
  marks: Partial<Record<keyof PageWords<'heart'>, React.HTMLAttributes<HTMLElement>>>;
  pieces: Readonly<Record<HeartPiece, ReadingPiece>>;
}

interface IconProps {
  size: number;
  strokeWidth: number;
}

/** A filled circle in a ring. Lucide's nearest has a dot too small to see as one. */
function CircleInRing({ size, strokeWidth }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="10" strokeWidth={strokeWidth} />
      <circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

const CARD_ICONS: Readonly<Record<OnboardingRead, React.ComponentType<IconProps>>> = {
  the_heart_behind_lelanea: CircleInRing,
  the_mission: Compass,
  about_the_creator: UserRound,
  the_lineage_of_lelanea: Network,
};

const FOCUS = cn(
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid',
  'focus-visible:outline-[var(--color-ring)]'
);

/**
 * Stage 2 of the introduction: the four pieces behind Lelanea on one page, each
 * opened by its card, and the Disclaimer and Terms as quieter links
 * (f-introduction t-206).
 *
 * Nothing has to be opened before moving on, and nothing marks what was.
 * Nothing here asks for agreement: that is the gate's, before the introduction.
 */
export function Heart({
  content: { words, marks, pieces },
  onBegin,
  headingRef,
  ...props
}: {
  content: HeartContent;
  /** Left out by the page editor's preview, where nothing is recorded. */
  onBegin?: () => void;
  /** The heading, for focus when this stage takes the place of the one before. */
  headingRef?: React.Ref<HTMLHeadingElement>;
} & Omit<React.ComponentPropsWithoutRef<'div'>, 'content'>) {
  const { piece, open, close } = useOpenPiece();
  const controls = React.useRef(new Map<HeartPiece, HTMLButtonElement>());
  const last = React.useRef<HeartPiece | null>(null);
  /** The page is still scrolled to where a control was pressed. Not so after a reload. */
  const inPlace = React.useRef(false);

  React.useEffect(() => {
    if (piece) last.current = piece;
  }, [piece]);

  /** What the button that opens a piece carries. */
  const opens = (id: HeartPiece) => ({
    type: 'button' as const,
    'aria-haspopup': 'dialog' as const,
    ref: (element: HTMLButtonElement | null) => {
      if (element) controls.current.set(id, element);
      else controls.current.delete(id);
    },
    onClick: () => {
      inPlace.current = true;
      open(id);
    },
  });

  return (
    <StagePanel stage="heart" {...props}>
      <header className="mt-10 flex flex-col items-center gap-4 text-center sm:mt-14">
        <p className="text-muted-foreground text-xs tracking-[0.22em] uppercase" {...marks.eyebrow}>
          {words.eyebrow}
        </p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="brand-display text-5xl text-balance text-[var(--color-heading)] outline-none sm:text-6xl"
          {...marks.headline}
        >
          {words.headline}
        </h1>
        <p
          className="text-xl text-balance text-[var(--color-secondary-ink)] italic"
          {...marks.tagline}
        >
          {words.tagline}
        </p>
        <p className="text-muted-foreground max-w-[26rem] text-balance" {...marks.intro}>
          {words.intro}
        </p>
      </header>

      <ul className="m-0 mt-9 flex list-none flex-col gap-3 p-0">
        {ONBOARDING_READS.map((id) => {
          const Icon = CARD_ICONS[id];
          const { title, line } = CARD_WORDS[id];
          return (
            <li key={id}>
              <button
                {...opens(id)}
                className={cn(
                  'flex w-full items-center gap-4 rounded-lg border border-[var(--color-card-border)] p-4 text-left',
                  'bg-[var(--read-card)] transition-colors duration-200 hover:bg-[var(--color-pill-hover)]',
                  'motion-reduce:transition-none sm:px-5',
                  FOCUS
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[var(--color-pill)] text-[var(--color-accent-ink)]"
                >
                  <Icon size={20} strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className="block text-lg leading-snug text-[var(--color-heading)]"
                    {...marks[title]}
                  >
                    {words[title]}
                  </span>{' '}
                  <span
                    className="text-muted-foreground mt-0.5 block text-sm leading-normal"
                    {...marks[line]}
                  >
                    {words[line]}
                  </span>
                </span>
                <ChevronRight
                  size={18}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="text-muted-foreground flex-none"
                />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 mb-6 flex flex-wrap items-center justify-center gap-x-6">
        {LEGAL_PIECES.map((id) => (
          <button
            key={id}
            {...opens(id)}
            className={cn(
              'text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center rounded-md px-2 text-sm',
              'underline decoration-1 underline-offset-4',
              FOCUS
            )}
          >
            <span {...marks[LEGAL_WORDS[id]]}>{words[LEGAL_WORDS[id]]}</span>
          </button>
        ))}
      </div>

      <StageButton onClick={onBegin}>
        <span {...marks.button}>{words.button}</span>
        <ArrowRight aria-hidden="true" />
      </StageButton>
      <p
        className="text-muted-foreground mt-4 text-center text-sm text-balance"
        {...marks.resources_note}
      >
        {words.resources_note}
      </p>

      <ReadingView
        piece={piece && pieces[piece]}
        closeLabel={words.close_piece}
        onClose={close}
        returnFocus={() => {
          const control = last.current && controls.current.get(last.current);
          // Without this a card half in view would be scrolled the rest of the way.
          control?.focus({ preventScroll: inPlace.current });
        }}
      />
    </StagePanel>
  );
}
