'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import {
  DEFAULT_THEME,
  PREFERS_DARK_QUERY,
  THEME_STORAGE_KEY,
  readStoredTheme,
  resolveTheme,
  type Theme,
  type ThemeChoice,
} from '@/lib/theme';

interface ThemeContextValue {
  /** The theme in force. */
  theme: Theme;
  /**
   * What is picked: a theme, or `system` while the device is followed. The
   * default theme until someone picks.
   *
   * LELANEA divergence (row 2). `theme` alone cannot tell "chose light" from
   * "following a device that is currently light", so a settings page that
   * shows the pick needs this as well.
   */
  choice: ThemeChoice;
  /** Pick a theme, or `system` to follow the device (divergence row 2). */
  setTheme: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

/**
 * LELANEA divergence — see `.context/app/platform-divergences.md`, row 2.
 *
 * Dark is the default, and following the device is a third thing someone can
 * pick in `/app/settings`. The storage key and the resolution are in
 * `lib/theme.ts`, shared with the no-flash script, so the first paint and the
 * first render cannot disagree.
 */

function prefersDark(): boolean {
  // `matchMedia` may be missing, and this runs inside a state initializer,
  // where a throw fails the render outright.
  return window.matchMedia?.(PREFERS_DARK_QUERY).matches ?? false;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(() => {
    if (typeof window === 'undefined') return DEFAULT_THEME;
    return readStoredTheme() ?? DEFAULT_THEME;
  });
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === 'undefined') return DEFAULT_THEME;
    return resolveTheme(readStoredTheme(), prefersDark());
  });

  // A pick that storage refused (a Safari private window throws on `setItem`).
  // It still stands for this session, so it outranks what storage says.
  const unsaved = useRef<ThemeChoice | null>(null);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
  }, [theme]);

  // When the device switches, resolve again. Storage is re-read each time, so a
  // pick made in another tab is honoured here too.
  useEffect(() => {
    // `MediaQueryList.addEventListener` is missing on Safari < 14, and a throw
    // inside an effect takes down the tree.
    const media = window.matchMedia?.(PREFERS_DARK_QUERY);
    if (!media?.addEventListener) return;

    const onChange = (event: MediaQueryListEvent) => {
      const picked = unsaved.current ?? readStoredTheme();
      setChoice(picked ?? DEFAULT_THEME);
      setThemeState(resolveTheme(picked, event.matches));
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  // The ONLY writer. Persisting here is what makes a pick explicit.
  const setTheme = useCallback((next: ThemeChoice) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
      unsaved.current = null;
    } catch {
      unsaved.current = next;
    }
    setChoice(next);
    setThemeState(resolveTheme(next, prefersDark()));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, choice, setTheme }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
