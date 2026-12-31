import * as React from 'react';

import { Button, type AppButtonProps } from '@/components/app/ui/button';
import { PrismGround } from '@/components/app/ui/prism-ground';
import { BRAND } from '@/lib/brand';
import {
  INTRODUCTION_STAGES,
  stageLabel,
  type IntroductionStage,
} from '@/lib/app/onboarding/stages';
import { cn } from '@/lib/utils';

/**
 * What the introduction's three stages share (f-introduction t-205): the lit
 * ground they stand on, the panel with its wordmark and stage marker, the place
 * kept for a logo, and the one main button.
 *
 * Every colour is a theme token, so the palette reaches all three stages.
 */

/**
 * Lelañea's logo, once she has given one: it then stands at the top of every
 * stage. Empty on purpose (owner, 31 December 2026). Do not draw a stand-in.
 */
const STAGE_LOGO: React.ReactNode = null;

/**
 * The whole view a stage is drawn in: the shards of light, and the panel in the
 * middle of them.
 *
 * It brings its own light because the shell lays `/app`'s page over the
 * conversation as a solid sheet, which hides the shell's. The ground is drawn
 * for a window (`position: fixed`), so `contain: paint` holds it to a
 * window-high box, which stays put while the stage scrolls over it. That box is
 * taller than the shell's pane, so its layer clips it with `overflow: clip`:
 * `hidden` would stop it sticking, and `clip-path` would leave the spare height
 * to scroll through.
 */
export function StageScreen({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cn('relative isolate flex min-h-full flex-col', className)} {...props}>
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 overflow-clip bg-[var(--color-ground)]"
      >
        <div className="sticky top-0 h-dvh [contain:paint]">
          <PrismGround variant="site" />
        </div>
      </div>
      <div className="mx-auto my-auto w-full max-w-[42rem] p-2 sm:px-0 sm:py-10">{children}</div>
    </div>
  );
}

/** Three short bars, the current one lit. A screen reader hears the words instead. */
export function StageMarker({
  stage,
  className,
}: {
  stage: IntroductionStage;
  className?: string;
}) {
  return (
    <p className={cn('flex items-center gap-1.5', className)}>
      <span className="sr-only">{stageLabel(stage)}</span>
      {INTRODUCTION_STAGES.map((entry) => (
        <span
          key={entry}
          aria-hidden="true"
          data-lit={entry === stage}
          className={cn(
            'h-0.5 w-5 rounded-full',
            entry === stage ? 'bg-[var(--color-accent-ink)]' : 'bg-[var(--color-border)]'
          )}
        />
      ))}
    </p>
  );
}

export interface StagePanelProps extends React.ComponentPropsWithoutRef<'div'> {
  stage: IntroductionStage;
  /** The first two stages centre the wordmark; the third puts it at the left. */
  wordmark?: 'center' | 'start';
  /** What stands in the logo's place. Takes no room while there is none. */
  logo?: React.ReactNode;
}

/** The tall panel: the wordmark, the stage marker, the logo's place, then the stage. */
export function StagePanel({
  stage,
  wordmark = 'center',
  logo = STAGE_LOGO,
  className,
  children,
  ...props
}: StagePanelProps) {
  return (
    <div
      className={cn(
        'text-foreground flex flex-col rounded-xl border border-[var(--color-card-border)]',
        'bg-[var(--color-sheet)] shadow-[var(--shadow-lift)]',
        'px-5 pt-6 pb-8 sm:px-14 sm:pt-9 sm:pb-12',
        className
      )}
      {...props}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <span
          className={cn(
            'text-[0.8125rem] leading-none tracking-[0.32em] text-[var(--color-accent-ink)] uppercase',
            // The tracking adds a gap after the last letter; this takes it back.
            '-mr-[0.32em]',
            wordmark === 'center' ? 'col-start-2' : 'col-start-1 justify-self-start'
          )}
        >
          {BRAND.name}
        </span>
        <StageMarker stage={stage} className="col-start-3 justify-self-end" />
      </div>
      <div data-stage-logo="" className="mx-auto mt-8 empty:hidden">
        {logo}
      </div>
      {children}
    </div>
  );
}

/** A stage's one main button: the panel's full width, fully rounded, copper. */
export function StageButton({
  className,
  ...props
}: Omit<AppButtonProps, 'variant' | 'size' | 'block'>) {
  // Long labels wrap on a narrow phone rather than running out of the panel.
  return (
    <Button
      type="button"
      size="lg"
      block
      className={cn('text-center whitespace-normal', className)}
      {...props}
    />
  );
}
