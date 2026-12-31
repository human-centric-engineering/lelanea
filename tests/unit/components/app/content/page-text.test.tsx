// @vitest-environment happy-dom

/** A page's own words as they are drawn (f-page-editor t-201). */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PageText } from '@/components/app/content/page-text';

describe('PageText', () => {
  it('keeps a line break, and bold that runs across it', () => {
    const { container } = render(
      <p>
        <PageText text={'It **is\nnot** so.'} />
      </p>
    );
    expect(container.innerHTML).toBe('<p>It <strong>is</strong><br><strong>not</strong> so.</p>');
  });
});
