import Link from 'next/link';

import { Button } from '@/components/app/ui/button';
import { TorusFigure } from '@/components/app/ui/torus-figure';
import { WAITLIST_ANCHOR } from '@/lib/site/config';
import styles from '@/components/app/site/atmosphere.module.css';

/**
 * The home page's last word (t-171): the torus, still, and the way in. The
 * one at the top of the page moves; this one is at rest.
 *
 * The page used to end on her channels, with the only waitlist form a long
 * scroll back up. This closes it the way the header does — the same action,
 * to the same form — without a sentence of persuasion: the page above has
 * said what this is, in her words, and the band only offers the door.
 *
 * The ground follows the page theme, as the bands above it do (t-178, the
 * prism): a soft pool of light behind the figure, pale in light and a deepening
 * of the umber in dark. It was deep teal water, dark in both themes; in the
 * prism the light is the page's, and a dark slab at its foot would shut it out.
 */
export function ClosingBand() {
  return (
    <section className={styles.closing} aria-labelledby="closing-heading">
      <div className={styles.closingInner}>
        {/* Decorative: the heading beneath it says what this is. */}
        <TorusFigure className={styles.closingFigure} sizes="(max-width: 560px) 80vw, 440px" />
        <h2 id="closing-heading" className={`brand-eyebrow ${styles.closingEyebrow}`}>
          when you are ready
        </h2>
        <Button asChild>
          <Link href={`/#${WAITLIST_ANCHOR}`}>Join the waitlist</Link>
        </Button>
      </div>
    </section>
  );
}
