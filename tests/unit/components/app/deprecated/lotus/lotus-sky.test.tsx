// @vitest-environment happy-dom

/** @see components/app/deprecated/lotus/lotus-sky.tsx */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { LotusSky } from '@/components/app/deprecated/lotus/lotus-sky';

it('draws a decorative sky behind the flower, and tells the flower it is on one', () => {
  render(<LotusSky>flower</LotusSky>);
  // The attribute is what gives the flower the sky's palette (`brand-theme.css`).
  const ground = screen.getByText('flower');
  expect(ground).toHaveAttribute('data-dot-ground', 'sky');
  expect(ground.previousElementSibling).toHaveAttribute('aria-hidden', 'true');
});
