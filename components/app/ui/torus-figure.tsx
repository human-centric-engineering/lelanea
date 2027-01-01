'use client';

import { useState } from 'react';
import Image from 'next/image';

import { cn } from '@/lib/utils';
import styles from '@/components/app/ui/torus-figure.module.css';

export interface TorusFigureProps {
  /** Send the pulse of light through the field. Without it, the still picture. */
  animated?: boolean;
  /** How wide it is shown, for the browser to choose a file by. */
  sizes: string;
  /** Fetch it ahead of the page's other images: for one at the top of a page. */
  priority?: boolean;
  /** Called once the picture is on the screen. */
  onDrawn?: () => void;
  className?: string;
}

/** One picture for each: the original's dark edges show on a pale page. */
const THEMES = ['light', 'dark'] as const;

/**
 * The torus: a human figure at the centre of a field of light. It takes the
 * lotus's place as the picture Lelanea opens with.
 *
 * Two layers. The picture is an image `next/image` serves at the size the
 * screen needs; the pulse is an SVG over it that animates itself. The pulse is
 * the smaller file, so it stays hidden until there is a picture under it. Inlined in the page instead, the
 * whole artwork ran at 25 frames a second in Safari's engine.
 *
 * It fills the width it is given and keeps its own shape. A reader who asked
 * for less motion gets the still picture.
 *
 * DECORATIVE. Every use sits beside the words it stands for.
 *
 * @see scripts/app/render-torus-assets.ts — where the two layers come from
 */
export function TorusFigure({
  animated = false,
  sizes,
  priority,
  onDrawn,
  className,
}: TorusFigureProps) {
  const [drawn, setDrawn] = useState(false);
  return (
    <div className={cn(styles.figure, className)} aria-hidden="true" data-testid="torus-figure">
      {THEMES.map((theme) => (
        // Lazy, always: the browser then fetches only the one the theme shows.
        <Image
          key={theme}
          src={`/torus/torus-still-${theme}.webp`}
          alt=""
          fill
          sizes={sizes}
          loading="lazy"
          fetchPriority={priority ? 'high' : undefined}
          draggable={false}
          onLoad={() => {
            setDrawn(true);
            onDrawn?.();
          }}
          className={styles[theme]}
        />
      ))}
      {animated ? (
        // A plain <img>: the optimiser refuses SVG, and this one is the animation.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/torus/torus-pulse.svg"
          alt=""
          draggable={false}
          className={cn(styles.pulse, drawn && styles.lit)}
        />
      ) : null}
    </div>
  );
}
