import { cn } from '@/lib/utils';

export interface BrandMarkProps {
  /** Its width and height, in pixels. */
  size?: number;
  className?: string;
}

/** From this size up, the drawing with twice the rings stays clear. */
const DETAILED_FROM = 40;

/** The two supplied drawings: each is a ring of equal circles through the middle. */
const SIMPLE = { rings: 8, radius: 13.3, stroke: 1.9, core: 4 } as const;
const DETAILED = { rings: 16, radius: 13.6, stroke: 0.95, core: 3 } as const;

/**
 * The small mark: the torus seen from above. Beside the wordmark in the site
 * bar, the footer and the shell nav, in the page guides, and beside each reply.
 *
 * It is the favicon's drawing without the favicon's dark tile, so the page shows
 * through it. Its colours are the `--color-mark-*` tokens: the supplied ones in
 * dark, deeper ones in light, where the originals are too pale to see.
 *
 * DECORATIVE. Every use sits beside the name it stands for. Where the mark is
 * the only content of a link, label the LINK, as the header and the shell nav do.
 */
export function BrandMark({ size = 30, className }: BrandMarkProps) {
  const { rings, radius, stroke, core } = size >= DETAILED_FROM ? DETAILED : SIMPLE;
  return (
    <svg
      viewBox="4 4 56 56"
      width={size}
      height={size}
      fill="none"
      strokeWidth={stroke}
      aria-hidden="true"
      focusable="false"
      data-testid="brand-mark"
      className={cn('block flex-none select-none', className)}
    >
      {Array.from({ length: rings }, (_, i) => {
        const angle = (i / rings) * 2 * Math.PI;
        return (
          <circle
            key={i}
            cx={(32 + radius * Math.sin(angle)).toFixed(2)}
            cy={(32 - radius * Math.cos(angle)).toFixed(2)}
            r={radius}
            stroke={i % 2 === 0 ? 'var(--color-mark-rose)' : 'var(--color-mark-gold)'}
          />
        );
      })}
      <circle cx="32" cy="32" r={core} fill="var(--color-mark-core)" />
    </svg>
  );
}
