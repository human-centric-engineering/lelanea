'use client';

import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type RefObject } from 'react';

import { announcePlay, onOtherPlay } from '@/components/app/shell/media-playback';

/** `754` → `12:34`; `3723` → `1:02:03`. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export interface AudioPlayback {
  audioRef: RefObject<HTMLAudioElement | null>;
  /** Spread on the `<audio>`, beside its `src`. */
  audioProps: ComponentPropsWithoutRef<'audio'>;
  /** Asked to play and not paused since, whether or not sound has started. */
  playing: boolean;
  /** Asked to play, and still waiting for sound. */
  loading: boolean;
  /** Played to the end, and not moved since. */
  ended: boolean;
  muted: boolean;
  /** Where it is, in seconds. */
  current: number;
  /** The file's own length, once it is known. */
  length: number | null;
  failed: boolean;
  /** Play or pause. After a failure, load the file again from where it was. */
  toggle: () => void;
  seek: (seconds: number) => void;
  toggleMute: () => void;
  /** Stop. A piece that failed is cleared, so it can be tried again. */
  stop: () => void;
}

/**
 * What every audio player here does, whatever it looks like: the resources
 * drawer's card (t-120) and the Invitation's narration (t-205).
 *
 * - **Nothing is fetched before play** (`preload="none"`), so there is no
 *   length and nothing to seek in until then.
 * - **One thing plays at a time** (`media-playback.ts`). A player announces
 *   itself on `playing`, when sound has actually started, so a play the browser
 *   declines or a file that fails stops nothing.
 * - **A player that leaves the page stops**: a media element taken out of the
 *   document pauses.
 *
 * @param id names this player to the others.
 * @param onFail runs before the failure is drawn, while focus is still where
 *   it was.
 */
export function useAudioPlayback(id: string, onFail?: () => void): AudioPlayback {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [length, setLength] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => onOtherPlay(id, () => audioRef.current?.pause()), [id]);

  const takeLength = (seconds: number) => {
    if (Number.isFinite(seconds) && seconds > 0) setLength(seconds);
  };

  // The element is there whenever a control beside it can be pressed.
  const withAudio = (act: (audio: HTMLAudioElement) => void) => {
    if (audioRef.current) act(audioRef.current);
  };

  const toggle = () =>
    withAudio((audio) => {
      if (!audio.paused && !audio.error) {
        audio.pause();
        return;
      }
      if (audio.error) {
        // A failed element refuses play() at once. `load()` clears the error and
        // the place; a time set before the file is known is where it starts.
        audio.load();
        audio.currentTime = current;
        setFailed(false);
      }
      // A rejected play() is either the file failing, which the `error` event
      // reports, or the browser declining, which leaves the button as it was and
      // stops nothing, since only an actual start is announced.
      audio.play()?.catch(() => undefined);
    });

  const seek = (seconds: number) => {
    // The bar follows the hand at once; `timeupdate` confirms it once the seek
    // lands. Without this a drag snaps back to the old place.
    setCurrent(seconds);
    setEnded(false);
    withAudio((audio) => {
      audio.currentTime = seconds;
    });
  };

  const toggleMute = () =>
    withAudio((audio) => {
      audio.muted = !audio.muted;
      setMuted(audio.muted);
    });

  const stop = () =>
    withAudio((audio) => {
      audio.pause();
      if (audio.error) {
        audio.load();
        setFailed(false);
        setCurrent(0);
        setLength(null);
      }
    });

  const audioProps: ComponentPropsWithoutRef<'audio'> = {
    preload: 'none',
    onPlay: () => {
      setPlaying(true);
      setLoading(true);
      setEnded(false);
    },
    onWaiting: () => setLoading(true),
    onPlaying: () => {
      setLoading(false);
      announcePlay(id);
    },
    onPause: () => {
      setPlaying(false);
      setLoading(false);
    },
    onEnded: () => {
      setPlaying(false);
      setLoading(false);
      setEnded(true);
    },
    onTimeUpdate: (event) => setCurrent(event.currentTarget.currentTime),
    // Some files report no finite length at first (`Infinity`) and give it
    // later, so both events are read.
    onLoadedMetadata: (event) => takeLength(event.currentTarget.duration),
    onDurationChange: (event) => takeLength(event.currentTarget.duration),
    onError: () => {
      onFail?.();
      setFailed(true);
      setPlaying(false);
      setLoading(false);
    },
  };

  return {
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
    stop,
  };
}
