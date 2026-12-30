// @vitest-environment happy-dom

/**
 * What the page editor finds in the real pages (f-page-editor t-200): every
 * field that is shown on the page has a marked place, even while it is empty,
 * and a visitor's page has neither the marks nor the empty places.
 */

import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ admin: false }));
vi.mock('@/lib/auth/utils', () => ({ hasRole: () => Promise.resolve(session.admin) }));
vi.mock('@/lib/app/content/document-store', async () =>
  (await import('@/tests/helpers/app/foundational-documents')).fakeDocumentStore()
);
vi.mock('@/lib/app/content/journey-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakeJourneyStore()
);
vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);
vi.mock('@/lib/app/content/admin/page-editor', () => ({
  getDraftWords: (id: PageId) => fakePageStore().getPageWords(id),
}));

import DataPage from '@/app/(public)/data/page';
import HomePage from '@/app/(public)/page';
import { pageDefinition, type PageId } from '@/lib/app/content/page-definitions';
import { fakePageStore } from '@/tests/helpers/app/content-stores';

const store = fakePageStore();
const asking = () => Promise.resolve({ words: 'draft' });

const PAGES = [
  ['home', HomePage],
  ['data', DataPage],
] as const;

beforeEach(() => {
  session.admin = false;
  store.reset();
});

describe.each(PAGES)('%s, with every field empty', (id, Page) => {
  const { fields } = pageDefinition(id)!;
  const onPage = fields.filter((field) => !field.offPage).map((field) => field.key);

  beforeEach(() => {
    store.edit(id, Object.fromEntries(fields.map((field) => [field.key, ''])));
  });

  it('gives an admin somewhere to type in each', async () => {
    session.admin = true;
    const { container } = render(await Page({ searchParams: asking() }));
    const marked = [...container.querySelectorAll<HTMLElement>('[data-page-field]')];
    expect(marked.map((element) => element.dataset.pageField)).toEqual(onPage);
  });

  it('draws no empty paragraph for a visitor, and no marks', async () => {
    const { container } = render(await Page({ searchParams: asking() }));
    expect(container.querySelector('[data-page-field], [data-page-borrowed]')).toBeNull();
    const empty = [...container.querySelectorAll('p')].filter((p) => p.textContent === '');
    // The strapline's own line is there whatever it says.
    expect(empty.filter((p) => !p.classList.contains('sr-only') && p.className !== 'brand-quote')).toEqual([]);
  });
});
