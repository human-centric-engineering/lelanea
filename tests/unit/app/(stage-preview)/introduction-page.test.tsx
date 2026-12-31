// @vitest-environment happy-dom

/**
 * The address the page editor shows a stage of the introduction at
 * (f-introduction t-205): admins only, the real stage, and a marked place for
 * every field that shows on it.
 */

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ admin: true }));
vi.mock('@/lib/auth/utils', () => ({ hasRole: () => Promise.resolve(session.admin) }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
}));
vi.mock('@/lib/app/content/document-store', async () =>
  (await import('@/tests/helpers/app/foundational-documents')).fakeDocumentStore()
);
vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);
const draft = vi.hoisted(() => ({ words: {} }));
vi.mock('@/lib/app/content/admin/page-editor', () => ({
  getDraftWords: async (id: PageId) => ({
    ...(await fakePageStore().getPageWords(id)),
    ...draft.words,
  }),
}));

import StagePreviewPage from '@/app/(stage-preview)/app/introduction/[stage]/page';
import { pageDefinition, type PageId } from '@/lib/app/content/page-definitions';
import { fakePageStore } from '@/tests/helpers/app/content-stores';

const open = (stage: string, search: Record<string, string> = { words: 'draft' }) =>
  StagePreviewPage({ params: Promise.resolve({ stage }), searchParams: Promise.resolve(search) });

const { fields, previewPath } = pageDefinition('invitation')!;
const marked = () =>
  [...document.querySelectorAll<HTMLElement>('[data-page-field]')].map(
    (element) => element.dataset.pageField
  );

beforeEach(() => {
  session.admin = true;
  draft.words = {};
  fakePageStore().reset();
});

describe('the Invitation’s preview', () => {
  it('is at the address its page names', () => {
    expect(previewPath).toBe('/app/introduction/invitation');
  });

  it('draws the stage with the draft, the name as an admin types it, and no recording of it', async () => {
    draft.words = { button: 'A drafted button' };
    render(await open('invitation'));
    expect(screen.getByText('Welcome, [First Name]')).toBeInTheDocument();
    expect(screen.getByText('Stage 1 of 3')).toBeInTheDocument();
    // Nothing to call: pressing it does nothing.
    screen.getByRole('button', { name: 'A drafted button' }).click();
  });

  it('gives an admin somewhere to type each field that shows, even with all of them empty', async () => {
    draft.words = Object.fromEntries(fields.map(({ key }) => [key, '']));
    render(await open('invitation'));
    expect(marked()).toEqual(fields.filter((field) => !field.offPage).map(({ key }) => key));
  });

  it('shows what is published, unmarked, when the draft is not asked for', async () => {
    draft.words = { button: 'A drafted button' };
    render(await open('invitation', {}));
    expect(screen.queryByText('A drafted button')).toBeNull();
    expect(marked()).toEqual([]);
  });

  it('is a 404 for anyone who is not an admin, and for a stage there is not', async () => {
    await expect(open('nope')).rejects.toThrow('404');
    await expect(open('constructor')).rejects.toThrow('404');
    session.admin = false;
    await expect(open('invitation')).rejects.toThrow('404');
  });
});

describe('the Heart page’s preview', () => {
  const heart = pageDefinition('heart')!;

  it('is at the address its page names, and draws the real stage from the draft', async () => {
    expect(heart.previewPath).toBe('/app/introduction/heart');
    draft.words = { mission_title: 'A drafted card' };
    render(await open('heart'));
    expect(screen.getByText('Stage 2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /A drafted card/ })).toBeInTheDocument();
  });

  it('gives an admin somewhere to type each field that shows, even with all of them empty', async () => {
    draft.words = Object.fromEntries(heart.fields.map(({ key }) => [key, '']));
    render(await open('heart'));
    expect(marked()).toEqual(heart.fields.filter((field) => !field.offPage).map(({ key }) => key));
  });

  it('is a 404 for anyone who is not an admin', async () => {
    session.admin = false;
    await expect(open('heart')).rejects.toThrow('404');
  });
});
