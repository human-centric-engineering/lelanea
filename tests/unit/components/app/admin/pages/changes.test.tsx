// @vitest-environment happy-dom

/** What changed, field by field, as the review and the versions show it (f-page-editor t-200). */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Changes } from '@/components/app/admin/pages/changes';
import { pageDefinition } from '@/lib/app/content/page-definitions';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const page = pageDefinition('welcome_email')!;
const words = buildPagesSeed().find(({ id }) => id === 'welcome_email')!.words;

describe('Changes', () => {
  it('shows only the fields that changed, marking what went and what came', () => {
    const { container } = render(
      <Changes
        page={page}
        before={{ ...words, greeting: 'Welcome, {{first_name}}. Glad you came.' }}
        after={{ ...words, greeting: 'Welcome, {{first_name}}. Glad you stayed.' }}
      />
    );

    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['Greeting']);
    expect(container.querySelector('del')?.textContent).toBe('came.');
    expect(container.querySelector('ins')?.textContent).toBe('stayed.');
    expect(container.querySelector('dd span')?.textContent).toBe(
      'Welcome, [First Name]. Glad you '
    );
  });
});
