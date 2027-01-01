import { cn } from '@/lib/utils';

export interface BrandMarkProps {
  /** Its width and height, in pixels. */
  size?: number;
  className?: string;
}

/** From this size up, the drawing with twice the rings stays clear. */
const DETAILED_FROM = 40;

/**
 * The small mark: the torus seen from above, on its own dark tile. Beside the
 * wordmark in the site bar, the footer and the shell nav, in the page guides,
 * and beside each reply. It is the favicon's drawing, so the tab and the page
 * carry the same one.
 *
 * DECORATIVE. Every use sits beside the name it stands for. Where the mark is
 * the only content of a link, label the LINK, as the header and the shell nav do.
 */
export function BrandMark({ size = 30, className }: BrandMarkProps) {
  const file = size >= DETAILED_FROM ? 'brand-mark-large' : 'brand-mark';
  return (
    // A plain <img>: a static SVG gains nothing from next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/torus/${file}.svg`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn('block flex-none select-none', className)}
    />
  );
}
