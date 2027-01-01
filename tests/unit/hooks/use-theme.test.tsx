// @vitest-environment happy-dom

/**
 * The theme provider's Lelanea half (divergence row 2): dark by default, the
 * device followed only when someone picks that, `choice`, and a pick whose
 * write failed.
 *
 * What upstream covers is in `tests/unit/lib/theme.test.tsx`.
 *
 * @see hooks/use-theme.tsx
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider, useTheme } from '@/hooks/use-theme';
import { NO_FLASH_THEME_SCRIPT } from '@/lib/theme';

/** A `matchMedia` we can drive, so an OS theme change is a real event. */
function installMatchMedia(prefersDark: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  let matches = prefersDark;

  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
      void listeners.add(listener),
    removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
      void listeners.delete(listener),
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;

  return {
    /** Simulate the user switching their machine's appearance. */
    switchTo(dark: boolean) {
      matches = dark;
      act(() => {
        for (const listener of listeners) {
          listener({ matches: dark } as MediaQueryListEvent);
        }
      });
    },
    get listenerCount() {
      return listeners.size;
    },
  };
}

function Probe() {
  const { theme, choice, setTheme } = useTheme();
  return (
    <>
      <span data-testid="theme">{theme}</span>
      <span data-testid="choice">{choice}</span>
      {(['light', 'dark', 'system'] as const).map((value) => (
        <button key={value} type="button" onClick={() => setTheme(value)}>
          {value}
        </button>
      ))}
    </>
  );
}

function renderProvider() {
  return render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>
  );
}

const currentTheme = () => screen.getByTestId('theme').textContent;
const currentChoice = () => screen.getByTestId('choice').textContent;
const pick = (name: 'light' | 'dark' | 'system') =>
  userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
});

afterEach(() => {
  localStorage.clear();
});

describe('with nothing picked', () => {
  it('is dark on a light device, and stays dark when the device switches', () => {
    const media = installMatchMedia(false);
    renderProvider();
    expect(currentTheme()).toBe('dark');
    expect(currentChoice()).toBe('dark');
    expect(document.documentElement).toHaveClass('dark');

    media.switchTo(true);
    media.switchTo(false);

    expect(currentTheme()).toBe('dark');
    expect(localStorage.getItem('theme')).toBeNull();
  });

  it('ignores a junk value in storage', () => {
    localStorage.setItem('theme', 'aubergine');
    installMatchMedia(false);
    renderProvider();
    expect(currentTheme()).toBe('dark');
    expect(currentChoice()).toBe('dark');
  });
});

describe('with a theme picked', () => {
  it('stores it, and the device cannot undo it', async () => {
    const media = installMatchMedia(false);
    renderProvider();

    await pick('light');
    expect(currentTheme()).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');

    media.switchTo(true);
    expect(currentTheme()).toBe('light');
    expect(currentChoice()).toBe('light');
  });

  it('keeps it even when the write fails', async () => {
    const media = installMatchMedia(false);
    // Spy on the INSTANCE: happy-dom's localStorage carries its own `setItem`.
    const write = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    try {
      renderProvider();
      await pick('light');
      expect(localStorage.getItem('theme')).toBeNull(); // the write really did fail

      media.switchTo(true);

      expect(currentTheme()).toBe('light');
      expect(currentChoice()).toBe('light');
    } finally {
      write.mockRestore();
    }
  });
});

describe('with the device picked', () => {
  it('shows what the device shows at once, and follows it from then on', async () => {
    const media = installMatchMedia(false);
    renderProvider();
    expect(currentTheme()).toBe('dark');

    await pick('system');
    expect(currentTheme()).toBe('light');
    expect(currentChoice()).toBe('system');
    expect(localStorage.getItem('theme')).toBe('system');

    media.switchTo(true);
    expect(currentTheme()).toBe('dark');
    media.switchTo(false);
    expect(currentTheme()).toBe('light');
  });

  it('is remembered on the next visit', () => {
    localStorage.setItem('theme', 'system');
    installMatchMedia(false);
    renderProvider();
    expect(currentTheme()).toBe('light');
    expect(currentChoice()).toBe('system');
  });

  it('takes up a pick made in another tab when the device switches', () => {
    localStorage.setItem('theme', 'system');
    const media = installMatchMedia(false);
    renderProvider();

    localStorage.setItem('theme', 'light');
    media.switchTo(true);

    expect(currentTheme()).toBe('light');
    expect(currentChoice()).toBe('light');
  });
});

it('unsubscribes from the media query on unmount', () => {
  const media = installMatchMedia(false);
  const { unmount } = renderProvider();
  expect(media.listenerCount).toBe(1);
  unmount();
  expect(media.listenerCount).toBe(0);
});

it('survives an environment with no matchMedia at all', () => {
  // @ts-expect-error — deleting a DOM API is the condition under test.
  delete window.matchMedia;
  localStorage.setItem('theme', 'system');
  expect(() => renderProvider()).not.toThrow();
  expect(currentTheme()).toBe('light');
});

it('is resolved before paint by the script the layout runs, which never writes', () => {
  const layout = readFileSync(path.join(process.cwd(), 'app', 'layout.tsx'), 'utf8');
  expect(layout).toContain('__html: NO_FLASH_THEME_SCRIPT');
  expect(NO_FLASH_THEME_SCRIPT).not.toContain('setItem');
});
