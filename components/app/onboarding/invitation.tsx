'use client';

import { BookOpen } from 'lucide-react';
import * as React from 'react';

import { NarrationPlayer } from '@/components/app/onboarding/narration-player';
import { StageButton, StagePanel } from '@/components/app/onboarding/stage';
import type { PageWords } from '@/lib/app/content/page-definitions';
import { INVITATION_NARRATION } from '@/lib/app/onboarding/narration';
import { cn } from '@/lib/utils';

/** Everything the stage shows, read and filled in on the server. */
export interface InvitationContent {
  words: PageWords<'invitation'>;
  /** The page editor's mark for each field's element. Empty for a member. */
  marks: Partial<Record<keyof PageWords<'invitation'>, React.HTMLAttributes<HTMLElement>>>;
  /** The whole welcome statement, already rendered with the name. */
  statement: React.ReactNode;
}

/**
 * Stage 1 of the introduction: a welcome by name, Lelañea's narration, and the
 * statement for anyone who would rather read (f-introduction t-205).
 *
 * The button works at once: nobody has to listen or read first. Opening the
 * statement leaves the narration playing, so it can be followed line by line;
 * moving on takes the player out of the page, which stops it.
 *
 * The statement opens under the control that opened it and focus stays on that
 * control, so closing it leaves a person where they were.
 */
export function Invitation({
  content: { words, marks, statement },
  onBegin,
  ...props
}: {
  content: InvitationContent;
  /** Left out by the page editor's preview, where nothing works. */
  onBegin?: () => void;
} & Omit<React.ComponentPropsWithoutRef<'div'>, 'content'>) {
  const [open, setOpen] = React.useState(false);
  const statementId = React.useId();

  return (
    <StagePanel stage="invitation" {...props}>
      <header className="mt-10 flex flex-col items-center gap-4 text-center sm:mt-14">
        <h1
          className="brand-display text-5xl text-balance text-[var(--color-heading)] sm:text-6xl"
          {...marks.headline}
        >
          {words.headline}
        </h1>
        <p className="mt-2 max-w-full text-xl break-words" {...marks.welcome}>
          {words.welcome}
        </p>
        <p className="text-muted-foreground max-w-[26rem] text-balance" {...marks.intro}>
          {words.intro}
        </p>
      </header>

      <div className="mt-9">
        <NarrationPlayer
          {...INVITATION_NARRATION}
          title={words.player_title}
          narrator={words.narrator}
          failedText={words.player_failed}
          titleProps={marks.player_title}
          narratorProps={marks.narrator}
        />
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls={statementId}
        onClick={() => setOpen((was) => !was)}
        className={cn(
          'text-foreground mx-auto mt-5 inline-flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm',
          'underline decoration-1 underline-offset-4 hover:text-[var(--color-heading)]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid',
          'focus-visible:outline-[var(--color-ring)]'
        )}
      >
        <BookOpen size={17} strokeWidth={1.6} aria-hidden="true" className="flex-none" />
        <span {...marks.read_instead}>{open ? words.close_statement : words.read_instead}</span>
      </button>

      {/* Always in the page, so the control names something that is there. */}
      <section
        id={statementId}
        aria-label="The welcome statement"
        hidden={!open}
        className="mx-auto mt-6 max-w-prose"
      >
        {statement}
      </section>

      <hr className="mt-6 mb-8 border-0 border-t border-[var(--color-divider)]" />

      <StageButton onClick={onBegin}>
        <span {...marks.button}>{words.button}</span>
      </StageButton>
      <p className="text-muted-foreground mt-4 text-center text-sm" {...marks.pace}>
        {words.pace}
      </p>
    </StagePanel>
  );
}
