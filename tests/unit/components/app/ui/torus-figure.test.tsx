// @vitest-environment happy-dom

/**
 * The torus and the small mark: what they load, and that they stay decoration.
 *
 * @see components/app/ui/torus-figure.tsx
 * @see components/app/ui/brand-mark.tsx
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BrandMark } from '@/components/app/ui/brand-mark';
import { TorusFigure } from '@/components/app/ui/torus-figure';

const pulse = () => document.querySelector('img[src="/torus/torus-pulse.svg"]');

describe('TorusFigure', () => {
  it('is the still picture unless asked to move', () => {
    const { rerender } = render(<TorusFigure sizes="100vw" />);
    expect(screen.getByTestId('torus-figure').querySelectorAll('img')).toHaveLength(2);
    expect(pulse()).toBeNull();

    rerender(<TorusFigure sizes="100vw" animated />);
    expect(pulse()).not.toBeNull();
  });

  it('has a picture for each theme, and lets the browser skip the hidden one', () => {
    render(<TorusFigure sizes="100vw" priority />);
    const pictures = [...screen.getByTestId('torus-figure').querySelectorAll('img')];
    for (const [i, theme] of ['light', 'dark'].entries()) {
      expect(pictures[i].getAttribute('src')).toContain(`torus-still-${theme}.webp`);
      // An eager image is fetched even when it is not displayed.
      expect(pictures[i]).toHaveAttribute('loading', 'lazy');
      expect(existsSync(path.join(process.cwd(), `public/torus/torus-still-${theme}.webp`))).toBe(
        true
      );
    }
  });

  it('is hidden from assistive technology', () => {
    render(<TorusFigure sizes="100vw" animated />);
    expect(screen.getByTestId('torus-figure')).toHaveAttribute('aria-hidden', 'true');
  });

  it('takes the light away for a reader who asked for less motion', () => {
    const css = readFileSync(
      path.join(process.cwd(), 'components/app/ui/torus-figure.module.css'),
      'utf8'
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.pulse\s*\{\s*display:\s*none/
    );
  });
});

describe('BrandMark', () => {
  it.each([
    [30, '/torus/brand-mark.svg'],
    [40, '/torus/brand-mark-large.svg'],
  ])('at %ipx is %s, square and decorative', (size, src) => {
    const { container } = render(<BrandMark size={size} />);
    const mark = container.querySelector('img');
    expect(mark).toHaveAttribute('src', src);
    expect(mark).toHaveAttribute('width', String(size));
    expect(mark).toHaveAttribute('height', String(size));
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(existsSync(path.join(process.cwd(), 'public', src))).toBe(true);
  });
});
