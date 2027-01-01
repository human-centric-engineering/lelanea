/**
 * Light / dark theme resolution, shared by the root layout's no-flash script
 * and `ThemeProvider` so the two cannot disagree.
 *
 * A stored value is a visitor's explicit pick and wins. Only an explicit pick
 * (`setTheme`) is ever written (#756).
 *
 * LELANEA divergence (row 2): with nothing stored the theme is dark, whatever
 * the device says (owner, 1 Jan 2027). Following `prefers-color-scheme` is a
 * pick like the other two, stored as `system`.
 *
 * A plain module, not `'use client'`: the layout is a server component and
 * needs the script string itself, not a client reference to it.
 */

export type Theme = 'dark' | 'light';

/** What someone can pick: a theme, or whichever one their device is showing. */
export type ThemeChoice = Theme | 'system';

/** In force until someone picks. */
export const DEFAULT_THEME: Theme = 'dark';

export const THEME_STORAGE_KEY = 'theme';

export const PREFERS_DARK_QUERY = '(prefers-color-scheme: dark)';

/** The visitor's explicit pick, or `null` when they have not made one. */
export function readStoredTheme(): ThemeChoice | null {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : null;
  } catch {
    // Storage blocked (private mode, sandboxed frame): no pick to honour.
    return null;
  }
}

export function resolveTheme(stored: ThemeChoice | null, prefersDark: boolean): Theme {
  if (stored === 'system') return prefersDark ? 'dark' : 'light';
  return stored ?? DEFAULT_THEME;
}

/**
 * Runs before first paint so the page never flashes the wrong theme. It reads
 * storage and never writes it. Keep it in step with `resolveTheme` —
 * `tests/unit/lib/theme.test.tsx` runs both over the same inputs.
 */
export const NO_FLASH_THEME_SCRIPT = `
(function() {
  var stored = null;
  try { stored = localStorage.getItem('${THEME_STORAGE_KEY}'); } catch (e) {}
  var theme = '${DEFAULT_THEME}';
  if (stored === 'light' || stored === 'dark') theme = stored;
  if (stored === 'system') {
    theme = window.matchMedia && window.matchMedia('${PREFERS_DARK_QUERY}').matches ? 'dark' : 'light';
  }
  document.documentElement.classList.add(theme);
})();
`;
