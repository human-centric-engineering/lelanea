'use client';

import { ExternalLink, Headphones, Pause, Play } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

import { formatClock, useAudioPlayback } from '@/components/app/shell/use-audio-playback';
import { useShellLayout } from '@/components/app/shell/use-shell-layout';
import { TIMED_CARD_CLASS, TIMED_DISC_CLASS } from '@/components/app/shell/video-card';
import type { AudioPlayer } from '@/lib/app/content/audio-hosts';
import type { ResourceAudioView } from '@/lib/app/content/resources';
import { cn } from '@/lib/utils';

/**
 * An audio piece in the resources drawer, playing inline in its card (owner
 * ruling, 1 Oct 2026; f-resources t-120). The prototype has no audio, so this is
 * the design: the card the drawer's other timed pieces use, with a play/pause
 * disc where the glyph was, and a progress bar and the time beneath. How it
 * plays, seeks and fails is `use-audio-playback.ts`, shared with the
 * Invitation's narration; what is here is the drawer's.
 *
 * ## What it fetches, and when
 *
 * `preload="none"`: nothing is downloaded until the reader presses play, so a
 * drawer listing three pieces costs nothing. Until then the total shown is the
 * length the admin entered; once the file's own length is known it is that.
 * The progress bar is disabled until then too, since there is nothing to seek
 * in.
 *
 * ## When it stops
 *
 * Starting a piece, or opening a video, pauses any other (`media-playback.ts`).
 * A piece announces itself on `playing`, when sound has actually started, so a
 * play the browser declines or a file that fails stops nothing. Closing the
 * drawer pauses it: the panel stays mounted when closed, so its sound would
 * otherwise carry on behind the work. Moving to something else in the
 * workspace stops it too: the drawer shows its loading state for the new key,
 * which takes the card out of the page, and a media element taken out of the
 * page stops.
 *
 * ## No captions yet
 *
 * Audio needs a transcript for a reader who cannot hear it. None exists for
 * her audio, so the card carries no `<track>` rather than an empty one, and a
 * transcript per piece is a Hub idea for when her audio arrives.
 *
 * ## When the file will not play
 *
 * The drawer offers this card only for a file the page may play
 * (`canPlayInPage`), so the CSP is not the usual cause. A file can still be
 * gone, or the network can drop. Then the card says it could not be played
 * here and offers the link. Keyboard focus on the play button or the progress
 * bar, which the failure replaces, moves to that link, so a keyboard reader is
 * not dropped to the top of the page. The failure is announced through a
 * status line that is always mounted and only changes its text: a live region
 * that arrives already holding its words is not read out. Closing the drawer
 * resets a failed piece, so reopening it lets the piece try again.
 *
 * The drawer refetches when its key changes, and also when a suggestion's pin
 * is cleared by navigating, so following a link after opening the drawer from
 * a suggestion stops the piece too.
 */
export function AudioCard({
  piece,
  player,
}: {
  piece: Pick<ResourceAudioView, 'id' | 'title' | 'subtitle' | 'duration' | 'href'>;
  player: AudioPlayer;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLAnchorElement>(null);
  const focusOpenOnFail = useRef(false);
  const progressId = useId();
  const { drawer } = useShellLayout();
  const { audioRef, audioProps, playing, current, length, failed, toggle, seek, stop } =
    useAudioPlayback(piece.id, () => {
      // Focus on the play button or the progress bar, both of which the
      // failure replaces, moves to the link; anywhere else it stays.
      focusOpenOnFail.current = cardRef.current?.contains(document.activeElement) ?? false;
    });

  // The drawer closed: stop. A piece that failed is reset, so it reopens able
  // to try again.
  const latestStop = useRef(stop);
  useEffect(() => {
    latestStop.current = stop;
  });
  useEffect(() => {
    if (drawer !== 'resources') latestStop.current();
  }, [drawer]);

  // The control that had focus is gone; give focus to the link that replaced it.
  useEffect(() => {
    if (failed && focusOpenOnFail.current) {
      focusOpenOnFail.current = false;
      openRef.current?.focus();
    }
  }, [failed]);

  const total = length === null ? piece.duration : formatClock(length);
  const Icon = playing ? Pause : Play;

  return (
    // The shared card frame, without its hover lift: this card is not one
    // thing to click but a player with controls inside it.
    <div
      ref={cardRef}
      className={cn(
        'px-[13px] pt-[11px] pb-3',
        TIMED_CARD_CLASS,
        'hover:translate-y-0 hover:shadow-none'
      )}
    >
      {/*
        Always mounted, so the change of text is what a screen reader hears.
        `aria-live` without `role="status"`: the drawer's own status line is
        the panel's one status.
      */}
      <span aria-live="polite" className="sr-only">
        {failed ? `${piece.title} could not be played here.` : ''}
      </span>
      {/*
        No <track>: there are no captions or transcripts for her audio yet, and
        an empty track would satisfy the rule while helping nobody. A
        transcript per piece is the real remedy, raised as a Hub idea (t-120).
      */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- no transcript exists yet; see above */}
      <audio ref={audioRef} src={player.src} {...audioProps} />
      <div className="flex items-start gap-3">
        {failed ? (
          <span aria-hidden="true" className={TIMED_DISC_CLASS}>
            <Headphones size={15} strokeWidth={1.6} />
          </span>
        ) : (
          <button
            type="button"
            onClick={toggle}
            // The label says the state ("Pause …" while it plays), so no
            // `aria-pressed`: a toggle's name must not change with its state.
            aria-label={`${playing ? 'Pause' : 'Play'} ${piece.title}`}
            className={cn(
              TIMED_DISC_CLASS,
              'transition-colors duration-200 ease-[var(--ease-brand)] hover:bg-[var(--color-pill-hover)]',
              'motion-reduce:transition-none',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid',
              'focus-visible:outline-[var(--color-ring)]'
            )}
          >
            <Icon size={15} strokeWidth={1.6} fill="currentColor" aria-hidden="true" />
          </button>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] leading-[1.35] font-medium text-[var(--color-heading)]">
            {piece.title}
          </span>
          <span className="text-muted-foreground mt-[3px] block text-[12px] leading-[1.5]">
            {piece.subtitle}
          </span>
        </span>
      </div>

      {failed ? (
        <p className="text-muted-foreground mt-2.5 text-[12px] leading-[1.5]">
          This could not be played here.{' '}
          <a
            ref={openRef}
            href={piece.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[var(--color-secondary-ink)] underline underline-offset-2"
          >
            Open it
            <ExternalLink size={11} strokeWidth={1.6} aria-hidden="true" />
          </a>
        </p>
      ) : (
        <div className="mt-2.5 flex items-center gap-3">
          <label htmlFor={progressId} className="sr-only">
            Position in {piece.title}
          </label>
          <input
            id={progressId}
            type="range"
            min={0}
            max={length ?? 0}
            step={1}
            value={Math.min(current, length ?? 0)}
            disabled={length === null}
            aria-valuetext={`${formatClock(current)} of ${total}`}
            onChange={(event) => seek(Number(event.target.value))}
            className={cn(
              'h-1 min-w-0 flex-1 cursor-pointer accent-[var(--color-primary)]',
              'disabled:cursor-default disabled:opacity-50'
            )}
          />
          <span className="text-muted-foreground flex-none text-[11.5px] tabular-nums">
            {formatClock(current)} / {total}
          </span>
        </div>
      )}
    </div>
  );
}
