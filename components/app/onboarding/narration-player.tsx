'use client';

import { LoaderCircle, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import * as React from 'react';

import styles from '@/components/app/onboarding/narration-player.module.css';
import { formatClock, useAudioPlayback } from '@/components/app/shell/use-audio-playback';
import { cn } from '@/lib/utils';

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ' +
  'focus-visible:outline-[var(--color-ring)]';

export interface NarrationPlayerProps {
  /** Names it to the other players, so that one thing plays at a time. */
  id: string;
  src: string;
  /** The file's length, shown before anything is downloaded. */
  seconds: number;
  title: string;
  narrator: string;
  /** What it says when the file will not play. */
  failedText: string;
  /** Attributes for the elements holding the title and the narrator: the page editor's marks. */
  titleProps?: React.HTMLAttributes<HTMLElement>;
  narratorProps?: React.HTMLAttributes<HTMLElement>;
}

/**
 * A recording, played on a stage (f-introduction t-205).
 *
 * How it plays, seeks and fails is `use-audio-playback.ts`, shared with the
 * drawer's audio card. Nothing is downloaded before play, so the line cannot be
 * moved until then and the length is the caller's until the file gives its own.
 *
 * The progress is a plain line, not bars: bars read as a measurement of the
 * sound, and these would not be one.
 *
 * A failure keeps the play button, which then loads the file again from where
 * it was. Only the progress row goes, so focus on it moves to that button.
 */
export function NarrationPlayer({
  id,
  src,
  seconds,
  title,
  narrator,
  failedText,
  titleProps,
  narratorProps,
}: NarrationPlayerProps) {
  const progressId = React.useId();
  const row = React.useRef<HTMLDivElement>(null);
  const playButton = React.useRef<HTMLButtonElement>(null);
  const {
    audioRef,
    audioProps,
    playing,
    loading,
    ended,
    muted,
    current,
    length,
    failed,
    toggle,
    seek,
    toggleMute,
  } = useAudioPlayback(id, () => {
    if (row.current?.contains(document.activeElement)) playButton.current?.focus();
  });

  const total = length ?? seconds;
  const at = Math.min(current, total);
  const Icon = loading ? LoaderCircle : playing ? Pause : ended ? RotateCcw : Play;
  const action = playing ? `Pause ${title}` : ended ? `Play ${title} again` : `Play ${title}`;
  const played: React.CSSProperties & Record<'--played', string> = {
    '--played': `${total > 0 ? (at / total) * 100 : 0}%`,
  };

  return (
    <div
      className="rounded-lg border border-[var(--color-card-border)] bg-[var(--read-card)] p-4 shadow-[var(--shadow-rest)] sm:p-5"
      data-testid="narration-player"
    >
      {/* Always mounted, so the change of text is what a screen reader hears. */}
      <span aria-live="polite" className="sr-only">
        {failed ? failedText : ''}
      </span>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the words are on the same screen: the caller shows the statement this reads */}
      <audio ref={audioRef} src={src} {...audioProps} />
      <div className="flex items-center gap-4">
        <button
          ref={playButton}
          type="button"
          onClick={toggle}
          aria-label={action}
          aria-busy={loading || undefined}
          className={cn(
            'bg-primary text-primary-foreground flex size-14 flex-none items-center justify-center rounded-full',
            'transition-colors duration-200 ease-[var(--ease-brand)] hover:bg-[var(--color-primary-hover)]',
            'motion-reduce:transition-none',
            FOCUS
          )}
        >
          <Icon
            aria-hidden="true"
            size={22}
            strokeWidth={1.8}
            fill={loading || ended ? 'none' : 'currentColor'}
            className={cn(
              loading && 'animate-spin motion-reduce:animate-none',
              // A triangle's middle is left of its box's.
              Icon === Play && 'translate-x-px'
            )}
          />
        </button>
        <div className="min-w-0 flex-1 text-left">
          <p className="text-lg leading-snug text-[var(--color-heading)]" {...titleProps}>
            {title}
          </p>
          <p className="text-muted-foreground mt-0.5 text-sm">
            <span {...narratorProps}>{narrator}</span>
            <span aria-hidden="true"> · </span>
            <span className="sr-only">, length </span>
            <span className="tabular-nums">{formatClock(total)}</span>
          </p>
        </div>
      </div>

      {failed ? (
        // The live line above has said it; this is for reading.
        <p aria-hidden="true" className="text-foreground mt-4 text-left text-sm">
          {failedText}
        </p>
      ) : (
        <div ref={row} className="mt-3">
          <label htmlFor={progressId} className="sr-only">
            Position in {title}
          </label>
          <input
            id={progressId}
            type="range"
            min={0}
            max={total}
            step={1}
            value={at}
            disabled={length === null}
            aria-valuetext={`${formatClock(at)} of ${formatClock(total)}`}
            onChange={(event) => seek(Number(event.target.value))}
            className={cn('block', styles.progress)}
            style={played}
          />
          <div className="text-muted-foreground flex items-center justify-between text-sm">
            <span className="tabular-nums">{loading ? 'Loading…' : formatClock(at)}</span>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Turn the sound on' : 'Turn the sound off'}
              className={cn(
                '-my-1 -mr-2 flex size-10 items-center justify-center rounded-full',
                'hover:text-foreground hover:bg-[var(--color-pill-hover)]',
                FOCUS
              )}
            >
              {muted ? (
                <VolumeX size={18} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <Volume2 size={18} strokeWidth={1.6} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
