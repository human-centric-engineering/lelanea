// @vitest-environment happy-dom

/**
 * The address the page editor shows a stage of the introduction at
 * (f-introduction t-205): admins only, the real stage, and a marked place for
 * every field that shows on it.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const HER_QUESTIONS = [
  { id: 'q1', number: 1, text: 'Her question?', core: true },
  { id: 'q2', number: 2, text: 'Another?', core: true },
];
const asked = vi.hoisted(() => ({ questions: [] as unknown[] }));
const apiPost = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/client')>();
  return { ...actual, apiClient: { ...actual.apiClient, post: apiPost } };
});
vi.mock('@/lib/app/onboarding/discovery-slots', () => ({
  getDiscoverySet: () =>
    Promise.resolve({
      moduleSlug: 'onboarding',
      preamble: { style: 'italic', text: 'Her preamble.' },
      questions: asked.questions,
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
  asked.questions = HER_QUESTIONS;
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

describe('Self-Inquiry’s preview', () => {
  const page = pageDefinition('self_inquiry')!;

  it('is at the address its page names, on the third stage, with Lelañea’s words marked', async () => {
    expect(page.previewPath).toBe('/app/introduction/self_inquiry');
    render(await open('self_inquiry'));
    expect(screen.getByText('Stage 3 of 3')).toBeInTheDocument();
    // Edited with the questions, so the editor says where and does not offer to type.
    for (const words of ['Her preamble.', 'Her question?']) {
      expect(screen.getByText(words)).toHaveAttribute('data-page-borrowed', 'questions');
    }
  });

  it('gives an admin somewhere to type each field that shows, even with all of them empty', async () => {
    draft.words = Object.fromEntries(page.fields.map(({ key }) => [key, '']));
    render(await open('self_inquiry'));
    expect(marked()).toEqual(page.fields.filter((field) => !field.offPage).map(({ key }) => key));
  });

  it('still shows the headings when there are no questions to show', async () => {
    asked.questions = [];
    render(await open('self_inquiry'));
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('saves nothing', async () => {
    render(await open('self_inquiry'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Tried out.' } });
    for (const button of ['Save and continue', 'Save and return later', 'Skip for now', 'Back']) {
      const control = screen.getByRole('button', { name: button });
      await waitFor(() => expect(control).toBeEnabled());
      fireEvent.click(control);
    }
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('is a 404 for a member', async () => {
    session.admin = false;
    await expect(open('self_inquiry')).rejects.toThrow('404');
  });
});
