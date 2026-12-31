import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ogLotusSize } from '@/components/app/ui/lotus-sizes';
import { BRAND } from '@/lib/brand';
import { getPageWords } from '@/lib/app/content/page-store';
import { logger } from '@/lib/logging';
import { STRAPLINE } from '@/lib/site/config';

export const alt = 'Lelanea — an invitation into conscious living';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
/** Per request, like the home page: the strapline is the page's own words (t-199). */
export const dynamic = 'force-dynamic';

/**
 * The social preview card, for every route that does not set its own.
 *
 * ## The lotus is read from `public/`, not from the design kit
 *
 * `.context/` is documentation and there is no promise it reaches a deployed
 * build; `public/` is the directory that exists to be served. So the mark is a
 * copy that lives with the app. It is read at render rather than imported
 * because Satori takes an image SOURCE, and a data URI is the one form that
 * needs no second network fetch from inside the renderer.
 *
 * ## The type is not the brand serif, and that is a known gap
 *
 * The three faces come from `next/font/google`, which resolves them into the
 * build output rather than into a path this file could read. Satori only uses
 * fonts handed to it, so the wordmark below renders in the renderer's bundled
 * face. Closing this properly means vendoring an Instrument Serif `.ttf` into
 * the repo — the licence (OFL) permits it, but adding a binary font asset is a
 * deliberate call rather than something to slip into this task. The card is
 * correct in palette, mark and words meanwhile.
 *
 * Everything else is the brand: the prism's ground, the ink, and the lotus.
 *
 * ## The three colours are the light-mode token VALUES, copied by hand
 *
 * Satori resolves no CSS variables — there is no stylesheet in this renderer —
 * so `var(--color-ground)` would render as nothing. The literals below are
 * therefore the only place in the app where a brand colour is written out, and
 * they are exported so a test can compare them against
 * `app/brand-theme.css` rather than trusting a comment. The first version of
 * this file claimed to track the tokens and did not: the ground was an invented
 * `#F7F3EE`, and the ink was `--color-foreground` under a comment saying
 * `--color-heading`.
 */

/**
 * Light-mode values from `app/brand-theme.css` — the ground is `--color-ground`,
 * the opaque colour under the light, because the page's `--color-background`
 * is glass in the prism and a card has no light behind it. Pinned by
 * `tests/unit/app/opengraph-image.test.tsx`, which parses the stylesheet — so
 * a palette change fails there rather than shipping a card that no longer
 * matches the site.
 *
 * One set for both versions of the palette (t-204): they share the light
 * theme's ground and type, and the card has no button.
 */
export const OG_COLORS = {
  background: '#f1e6da',
  heading: '#1f1a1c',
  mutedForeground: '#5c5357',
} as const;

/** The home page's strapline, or the one it was first given if it cannot be read. */
async function strapline(): Promise<string> {
  try {
    return (await getPageWords('home')).strapline;
  } catch (error) {
    // A shared link must still unfurl. The home page itself fails loudly.
    logger.error('Social card could not read the strapline', error);
    return STRAPLINE;
  }
}

export default async function OpengraphImage() {
  const lotus = await readFile(join(process.cwd(), 'public', 'lotus-mark.svg'));
  const lotusSrc = `data:image/svg+xml;base64,${lotus.toString('base64')}`;
  // The file's own aspect, computed from the same frame that baked it.
  const lotusSize = ogLotusSize();

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
        backgroundColor: OG_COLORS.background,
        color: OG_COLORS.heading,
      }}
    >
      {/* A bare <img> is what Satori renders; next/image does not exist
            inside ImageResponse. Decorative — the name is the next element. */}
      <img src={lotusSrc} alt="" width={lotusSize.width} height={lotusSize.height} />
      <div style={{ fontSize: 76, letterSpacing: -1 }}>{BRAND.name}</div>
      <div style={{ fontSize: 30, color: OG_COLORS.mutedForeground, letterSpacing: 4 }}>
        {await strapline()}
      </div>
    </div>,
    // Not the renderer's year-long immutable default: an edit has to get out.
    { ...size, headers: { 'Cache-Control': 'public, max-age=3600' } }
  );
}
