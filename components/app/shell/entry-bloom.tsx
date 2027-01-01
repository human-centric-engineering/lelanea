'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { seenTimeout } from '@/components/app/ui/seen-timeout';
import { TorusFigure } from '@/components/app/ui/torus-figure';
import { useReducedMotion } from '@/components/app/ui/use-reduced-motion';
import { SHELL_OVERLAY_ATTR } from '@/components/app/shell/use-shell-layout';
import { cn } from '@/lib/utils';

import styles from '@/components/app/shell/entry-bloom.module.css';

/**
 * How long the torus is shown before the cover starts to lift: half a turn of
 * its light, and as long as the lotus before it took to open.
 */
export const ENTRY_OPENED_MS = 2820;

/** The fade once it has been seen — long enough to read as a fade-out, not a cut. */
const FADE_MS = 900;

/** The figure fades in over this long as it starts to rise. */
const FADE_IN_MS = 1000;

/**
 * It drifts up the whole time it is shown and on through the fade-out, so it
 * is still rising as it disappears rather than stopping and then vanishing.
 */
const DRIFT_MS = ENTRY_OPENED_MS + FADE_MS;

/**
 * The longest the cover waits for its picture on a slow connection. After this
 * it lifts without having shown one.
 */
const PICTURE_WAIT_MS = 2500;

/**
 * If JavaScript never arrives, CSS lifts the cover on its own this long after
 * the page loads: its time on screen, plus a beat. See `failsafe` below.
 */
const FAILSAFE_MS = ENTRY_OPENED_MS + 600;

/**
 * Whether this document has already shown the bloom. Module scope is exactly
 * "this page load": a refresh or a new visit starts a fresh module, while a
 * link from Profile back into `/app` remounts the layout in the SAME document
 * — and that is moving around, not a visit, so it does not replay.
 */
let shownThisDocument = false;

/** Has the CSS fail-safe already started lifting the cover by itself? */
function failsafeHasRun(element: HTMLElement | null): boolean {
  const animations = element?.getAnimations?.();
  if (animations) {
    return animations.some(
      (a) =>
        (a as CSSAnimation).animationName?.includes('lift') &&
        Number(a.currentTime ?? 0) >= FAILSAFE_MS
    );
  }
  // No Web Animations API: navigation start is no later than the animation's
  // start, so this errs toward skipping a cover rather than restoring one.
  return performance.now() >= FAILSAFE_MS;
}

/**
 * The entry bloom: the torus, its light moving, over the shell on every full page load —
 * a first visit, a return, a browser refresh, a deep link — and then fades to
 * the page the reader loaded.
 *
 * ## Every load, and only loads (owner ruling, 3 Oct 2026 — t-132)
 *
 * It used to play once per tab session (`sessionStorage`), on §6.9's "it opens
 * once per session". The owner asked for it on every return and every refresh.
 * It plays on the first mount in each document: a refresh or a new visit is a
 * new document; a link inside the app keeps the `/app` layout mounted; and a
 * link back in from Profile or Settings remounts it in a document that has
 * already bloomed (`shownThisDocument`). Moving around never replays it.
 *
 * It overlays the route rather than redirecting, so what is under it when it
 * fades is exactly the URL that was loaded.
 *
 * ## It covers the page from the first paint
 *
 * The overlay is in the server HTML, so there is no flash of the shell before
 * it. (While the bloom was once per session it could not be: the server cannot
 * read `sessionStorage`, so it started hidden and an effect decided.)
 *
 * A server-rendered cover has a failure mode a client-only one did not: if the
 * scripts never run, nothing would ever take it away. So until this component
 * has mounted, a CSS animation fades it out by itself after `FAILSAFE_MS`; once
 * JavaScript is alive the class comes off and the bloom's own clock rules — so
 * a phone that hydrates late still gets the whole opening, and one that hydrates
 * after the fail-safe has run does not get the cover back (`failsafeHasRun`).
 *
 * ## Skippable
 *
 * Seeing it on every refresh is the point, but someone reloading in a hurry
 * should not have to wait: a click, a tap, Escape or Tab lets it go at once.
 */
export function EntryBloom() {
  const [phase, setPhase] = useState<'showing' | 'leaving' | 'done'>('showing');
  const [hydrated, setHydrated] = useState(false);
  // Whether the torus has loaded: its time on screen is counted from then.
  const [drawn, setDrawn] = useState(false);
  const reduced = useReducedMotion();
  // Whether the tab is seen: the rise is held while it is not.
  const [seen, setSeen] = useState(true);
  const cover = useRef<HTMLDivElement>(null);
  const decided = useRef(false);

  /**
   * Decided once per instance, before the browser paints.
   *
   * - Already shown in this document (a link back into `/app`): gone, with no
   *   frame of cover.
   * - The fail-safe already ran (a phone slow enough to hydrate after it):
   *   gone. Dropping the fail-safe class here would otherwise snap the cover
   *   back over an app the reader is already using (code review, t-132).
   *
   * A ref, not the module flag alone, so StrictMode's simulated remount of the
   * same instance does not read its own write and skip the bloom.
   */
  useLayoutEffect(() => {
    if (decided.current) return;
    decided.current = true;
    if (shownThisDocument || failsafeHasRun(cover.current)) setPhase('done');
    shownThisDocument = true;
    // Before the first frame that runs the rise, so a tab loaded in the
    // background never starts it.
    setSeen(!document.hidden);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || phase !== 'showing') return;
    const onVisibility = () => setSeen(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    // Counted only while the tab is seen, so one opened in the background is
    // still there to see. Nobody who asked for less motion waits for it. Asked
    // directly as well: the hook's first answer is always `false`.
    const still =
      reduced || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    const cancel = seenTimeout(
      () => setPhase((now) => (now === 'showing' ? 'leaving' : now)),
      still ? 0 : drawn ? ENTRY_OPENED_MS : PICTURE_WAIT_MS
    );
    return () => {
      cancel();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hydrated, phase, reduced, drawn]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const timer = setTimeout(() => setPhase('done'), FADE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'showing') return;
    // Escape skips it. So does Tab: the shell under the cover is focusable,
    // and a keyboard reader should not be moving through controls they cannot
    // see.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') setPhase('leaving');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div
      // Purely decorative and briefly on top of everything: a screen reader
      // should hear the shell, not an unnamed overlay. Escape or Tab (above) is
      // the keyboard's way past it; the click below is the pointer's.
      aria-hidden="true"
      /*
        The same claim as `pointer-events-auto` below, made to the things that
        listen on `document` rather than to the ones that hit-test.
        `shell-nav.tsx`'s click-away fires wherever the press lands, and this
        overlay is neither a control nor inside the nav — so a click during the
        bloom collapsed the reader's menu as their very first interaction with
        the app. `pointer-events-auto` cannot help with that: it stops the
        press reaching what is UNDER the overlay, and a document listener is
        not under anything.
      */
      {...{ [SHELL_OVERLAY_ATTR]: '' }}
      // A press anywhere skips it. It is the press itself the reader meant, not
      // whatever lies under the cover, so it is consumed here (see above).
      onClick={() => setPhase('leaving')}
      className={cn(
        // The sheet, not `bg-background`: in the prism that token is glass, and
        // a cover that shows the shell through it covers nothing (t-177).
        'fixed inset-0 z-[100] flex items-center justify-center bg-[var(--color-sheet)]',
        // Solid to the pointer while opaque, so a click cannot land on a nav
        // item the reader cannot see; released for the fade, so the shell is
        // live as it appears.
        phase === 'leaving' ? 'pointer-events-none' : 'pointer-events-auto',
        // The duration is an inline style, not a class: Tailwind extracts class
        // names statically, so `duration-[${FADE_MS}ms]` would compile to
        // nothing and the fade would snap.
        'transition-opacity ease-[var(--ease-brand)] motion-reduce:transition-none',
        phase === 'leaving' ? 'opacity-0' : 'opacity-100',
        !hydrated && styles.failsafe
      )}
      style={{ transitionDuration: `${FADE_MS}ms`, animationDelay: `${FAILSAFE_MS}ms` }}
      ref={cover}
      data-testid="entry-bloom"
      data-hydrated={hydrated ? 'true' : undefined}
    >
      {/*
        Large, fading in and drifting slowly up the screen while it opens, then
        fading out with the cover (owner, 3 Oct 2026). The drift is a deliberate
        exception to §6.5's 4–8px translation limit, asked for by name; reduced
        motion gets neither the drift nor the fade-in (the module's media query).
        Capped by height as well as width, so a landscape phone does not crop it
        as it rises: 94dvh across is 64dvh tall in the artwork's shape.
      */}
      <div
        className={cn('w-[min(92vw,760px,94dvh)]', styles.rise)}
        style={{
          animationDuration: `${FADE_IN_MS}ms, ${DRIFT_MS}ms`,
          // Held until JavaScript is alive and the picture has loaded, which is
          // when the cover's clock starts: run from the first paint, a slow page
          // finished the rise before anyone saw it. Until then the figure is not yet shown
          // (the fade-in's start state) over the plain cover.
          // And held while the tab is not seen, as that clock is.
          animationPlayState: hydrated && seen && drawn ? 'running' : 'paused',
        }}
        data-testid="entry-bloom-rise"
      >
        <TorusFigure
          animated
          priority
          sizes="(max-width: 826px) 92vw, 760px"
          onDrawn={() => setDrawn(true)}
        />
      </div>
    </div>
  );
}
