/**
 * Which version of the palette this deployment shows (t-204).
 *
 * `earth` is Lelañea's own and the default. `prism` is the one it replaced,
 * kept so that going back is a setting and not a change to the code. Both are
 * in `app/brand-theme.css`, where `earth` is the base and `prism` is what a
 * class on `<html>` turns on.
 *
 * It is a deployment setting and never a member's: `LELANEA_PALETTE`, read on
 * the server (`lib/app/env.ts`). Pure, so the browser, a script and a test can
 * all use it.
 *
 * @see .context/app/brand-theme.md, "The two versions"
 */
export const PALETTES = ['earth', 'prism'] as const;

export type Palette = (typeof PALETTES)[number];

export const DEFAULT_PALETTE: Palette = 'earth';

/**
 * The version a setting names. Missing or unknown means Lelañea's: a colour
 * must never stop a deployment starting, so this never throws. Case and stray
 * spaces are forgiven, because the value is typed into a dashboard.
 */
export function resolvePalette(value: string | undefined): Palette {
  const wanted = value?.trim().toLowerCase();
  return PALETTES.find((palette) => palette === wanted) ?? DEFAULT_PALETTE;
}

/** The class `<html>` carries for a version; none for the default. */
export function paletteClass(palette: Palette): string {
  return palette === DEFAULT_PALETTE ? '' : `palette-${palette}`;
}
