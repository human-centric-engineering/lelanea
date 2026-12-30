// @vitest-environment happy-dom

/**
 * The home page shows its own words, read from the database per request
 * (f-page-editor t-199).
 *
 * Two things only a render can show. First, the page shows what the ROW says:
 * each case edits the stored page and finds the edit. Second, nothing else is
 * read: until t-199 the page was cut from passages of three documents, and a
 * rewrite of the welcome statement grew one of its cards to five paragraphs.
 *
 * `layout-metadata.test.ts` (Sunrise's) checks a page's static title for a
 * doubled brand. This page exports `generateMetadata` instead, so that row skips
 * it (`.context/app/platform-divergences.md` row 24), and the title case here replaces it.
 *
 * @see app/(public)/page.tsx
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/app/content/document-store', async () =>
  (await import('@/tests/helpers/app/foundational-documents')).fakeDocumentStore()
);
vi.mock('@/lib/app/content/journey-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakeJourneyStore()
);
vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);

import { render, screen } from '@testing-library/react';

import HomePage, { dynamic, generateMetadata } from '@/app/(public)/page';
import { fakePageStore } from '@/tests/helpers/app/content-stores';
import { fakeDocumentStore } from '@/tests/helpers/app/foundational-documents';

const documents = fakeDocumentStore();
const store = fakePageStore();

beforeEach(() => {
  documents.reset();
  store.reset();
});

describe('home page metadata', () => {
  it('takes the title and description from the row, so an edit reaches search', async () => {
    store.edit('home', { search_title: 'Edited title', search_description: 'An edited line.' });

    const metadata = await generateMetadata();

    expect(metadata.title).toEqual({ absolute: 'Edited title' });
    expect(metadata.description).toBe('An edited line.');
  });

  it('keeps an absolute title, so the group template cannot double the brand', async () => {
    const metadata = await generateMetadata();

    expect(metadata.title).toEqual({ absolute: 'Lelanea — an invitation into conscious living' });
    expect(metadata.alternates?.canonical).toBe('/');
  });

  it('renders at request time, so an edit is not frozen into a build', () => {
    expect(dynamic).toBe('force-dynamic');
  });
});

describe('home page content', () => {
  it('renders every word it owns from the row', async () => {
    store.edit('home', {
      strapline: 'edited strapline',
      headline: 'Edited headline.',
      intro: 'Edited intro one.\n\nEdited intro two.',
      quote: 'Edited quote.',
      card1_title: 'Edited first title',
      card1_body: 'Edited first beat.\n\nEdited second beat.',
      card2_title: 'Edited second title',
      card2_body: 'Edited second card.',
      card3_title: 'Edited third title',
      card3_body: 'Edited third card.',
    });

    render(await HomePage());

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Edited headline.');
    for (const text of [
      'edited strapline',
      'Edited intro one.',
      'Edited intro two.',
      'Edited quote.',
      'Edited first title',
      'Edited first beat.',
      'Edited second beat.',
      'Edited second title',
      'Edited second card.',
      'Edited third title',
      'Edited third card.',
    ]) {
      expect(screen.getByText(text), text).toBeInTheDocument();
    }
  });

  it('reads no document, so no edit to one can change it', async () => {
    documents.empty();

    render(await HomePage());

    // The card as it first read, not the rewritten welcome statement.
    expect(screen.getByText('This is not simply an app.')).toBeInTheDocument();
  });

  it('says the strapline once: the arc on the water repeats the caption (t-184)', async () => {
    render(await HomePage());

    // The caption is in the page, above the heading, for assistive technology
    // only; the words on the water are decoration.
    const caption = screen.getByText('transcendental coaching, at your own pace');
    expect(caption.className).toContain('sr-only');
    expect(caption.compareDocumentPosition(screen.getByRole('heading', { level: 1 }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    const arc = screen.getByTestId('dot-lotus-strap');
    expect(arc).toHaveAttribute('aria-hidden', 'true');

    // The same words, letter for letter: change one and this fails.
    const written = [...arc.querySelectorAll('tspan')]
      .map((letter) => letter.textContent?.replace('\u00a0', ' '))
      .join('');
    expect(written).toBe(caption.textContent);
  });

  it('fails loudly when the row is missing a field, rather than rendering a hole', async () => {
    store.drop('home', 'card3_body');

    await expect(HomePage()).rejects.toThrow(/page "home" failed validation[\s\S]*card3_body/);
  });
});
