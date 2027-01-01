// @vitest-environment happy-dom

/**
 * The agent's mark beside a reply: the brand mark, still, cut to a disc.
 *
 * @see components/app/conversation/turns.tsx
 */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HerMark } from '@/components/app/conversation/turns';
import { CONVERSATION_COPY } from '@/lib/app/conversation/copy';

describe('HerMark', () => {
  it('is the brand mark, filling the disc', () => {
    const { container } = render(<HerMark />);
    const mark = container.querySelector('img');
    expect(mark).toHaveAttribute('src', '/torus/brand-mark.svg');
    expect(mark).toHaveAttribute('width', '30');
  });

  it('is named by its title, the picture itself decoration', () => {
    const { container } = render(<HerMark />);
    expect(container.firstElementChild).toHaveAttribute('title', CONVERSATION_COPY.herMark);
    expect(container.querySelector('img')).toHaveAttribute('aria-hidden', 'true');
  });
});
