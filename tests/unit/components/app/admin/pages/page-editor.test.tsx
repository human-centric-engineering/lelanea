// @vitest-environment happy-dom

/**
 * The page editor's screen (f-page-editor t-200): typing keeps a draft, a
 * refused save keeps what was typed, and nothing is published without a review.
 * `fetch` is mocked at the boundary; the page itself is stood in for.
 */

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PageCanvasProps } from '@/components/app/admin/pages/page-canvas';

const canvas = vi.hoisted(() => ({ props: null as PageCanvasProps | null }));
vi.mock('@/components/app/admin/pages/page-canvas', () => ({
  PageCanvas: (props: PageCanvasProps) => {
    canvas.props = props;
    return <div data-testid="canvas" data-screen={props.screen} />;
  },
}));

import { PageEditor } from '@/components/app/admin/pages/page-editor';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import { pageDefinition } from '@/lib/app/content/page-definitions';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const published = (id: string) => buildPagesSeed().find((page) => page.id === id)!.words;
const HOME = published('home');

const view = (draft: Record<string, string> | null = null, version = 1): PageEditorView => ({
  id: 'home',
  revision: 3,
  published: HOME,
  draft: draft && {
    words: { ...HOME, ...draft },
    version,
    updatedAt: new Date('2026-12-30T10:00:00Z'),
    editorEmail: 'admin@example.com',
    behind: false,
  },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const ok = (data: unknown) => json(200, { success: true, data });
const refused = (message: string, details?: unknown) =>
  json(409, { success: false, error: { code: 'CONFLICT', message, details } });

let fetchMock: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
const calls = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    method: init.method,
    url,
    body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
  }));

function open(initial = view(), id = 'home') {
  const user = userEvent.setup();
  render(<PageEditor page={pageDefinition(id)!} initialView={initial} />);
  return user;
}
const headline = () => screen.getByRole('textbox', { name: 'Headline' });
const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('PageEditor', () => {
  it('has nothing to review or discard until something changes', () => {
    open();
    expect(screen.getByRole('status').textContent).toMatch(/Published.*what everyone sees/);
    expect(button('Review and publish')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Discard draft' })).toBeNull();
  });

  it('keeps a draft after a pause in typing, and shows the same words on the page', async () => {
    fetchMock.mockResolvedValueOnce(ok({ page: view({ headline: 'New' }) }));
    const user = open();
    await user.clear(headline());
    await user.type(headline(), 'New');
    expect(canvas.props?.words.headline).toBe('New');

    await screen.findByText('Draft saved. Not published yet.', undefined, { timeout: 3000 });
    expect(calls()).toEqual([
      {
        method: 'PUT',
        url: '/api/v1/admin/app/pages/home/draft',
        body: { words: { ...HOME, headline: 'New' }, draftVersion: null },
      },
    ]);
  });

  it('takes words typed on the page, and names the draft it last saved', async () => {
    fetchMock.mockImplementation((_url, init) => {
      const sent = JSON.parse(typeof init.body === 'string' ? init.body : '{}') as {
        words: Record<string, string>;
      };
      return Promise.resolve(ok({ page: view({ headline: sent.words.headline }, 5) }));
    });
    open(view({ headline: 'Before' }, 4));
    act(() => canvas.props!.onType('headline', 'On the page'));
    expect(headline()).toHaveValue('On the page');
    await waitFor(() => expect(calls()).toHaveLength(1), { timeout: 3000 });
    expect(calls()[0].body).toMatchObject({ draftVersion: 4 });
  });

  it('keeps what was typed when a save is refused, stops saving, and offers the latest', async () => {
    fetchMock.mockResolvedValueOnce(refused('The draft has changed.', { reason: 'draft_moved' }));
    const user = open();
    act(() => canvas.props!.onType('headline', 'Mine'));

    await screen.findByText('The draft has changed.', undefined, { timeout: 3000 });
    expect(headline()).toHaveValue('Mine');
    act(() => canvas.props!.onType('headline', 'Mine again'));
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(calls()).toHaveLength(1);

    fetchMock.mockResolvedValueOnce(ok({ page: view({ headline: 'Theirs' }, 2) }));
    await user.click(button('Show the latest words'));
    await waitFor(() => expect(headline()).toHaveValue('Theirs'));
    expect(screen.queryByText('The draft has changed.')).toBeNull();
  });

  it('reviews every change, then publishes with the note', async () => {
    const user = open(view({ headline: 'A new headline' }, 2));
    await user.click(button('Review and publish'));
    const dialog = await screen.findByRole('dialog', { name: /Review your changes to Home/ });
    expect(
      within(dialog)
        .getAllByRole('term')
        .map((term) => term.textContent)
    ).toEqual(['Headline']);
    expect(dialog.querySelector('ins')?.textContent).toContain('new');

    await user.type(within(dialog).getByRole('textbox'), 'Shorter');
    fetchMock.mockResolvedValueOnce(refused('The published words moved.'));
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    await within(dialog).findByText('The published words moved.');

    fetchMock.mockResolvedValueOnce(
      ok({ page: { ...view(), revision: 4, published: { ...HOME, headline: 'A new headline' } } })
    );
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    await screen.findByText('Published. This is what everyone sees now.');
    expect(calls().at(-1)).toEqual({
      method: 'POST',
      url: '/api/v1/admin/app/pages/home/publish',
      body: { draftVersion: 2, revisionRead: 3, note: 'Shorter' },
    });
    expect(button('Review and publish')).toBeDisabled();
  });

  it('will not publish words that outgrow their place, and says which', async () => {
    const user = open({
      ...view({ headline: 'x'.repeat(90) }),
      draft: { ...view({ headline: 'x'.repeat(90) }).draft!, behind: true },
    });
    expect(canvas.props?.over.has('headline')).toBe(true);
    expect(screen.getByText('Too long for its place by 10 characters.')).toBeInTheDocument();

    await user.click(button('Review and publish'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/"Headline" is 10 characters longer/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/published words changed after this draft/)
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Publish' })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // The keyboard is where it was, not back at the top of the page.
    await waitFor(() => expect(button('Review and publish')).toHaveFocus());
  });

  it('lists the versions, compares one, and restores it to the draft', async () => {
    const entry = { origin: 'admin', editorId: 'a', changedAt: '2026-12-29T10:00:00Z' };
    fetchMock.mockResolvedValueOnce(
      ok({
        versions: [
          {
            ...entry,
            revision: 3,
            snapshot: HOME,
            changedFields: ['quote'],
            note: 'Calmer',
            editorEmail: 'a@example.com',
          },
          {
            ...entry,
            revision: 2,
            snapshot: HOME,
            changedFields: ['gone'],
            note: null,
            editorEmail: null,
          },
          {
            ...entry,
            revision: 1,
            snapshot: { ...HOME, quote: 'Old quote' },
            changedFields: [],
            note: null,
            origin: 'seed',
            editorEmail: null,
          },
        ],
      })
    );
    const user = open();
    await user.click(button('Versions'));
    const dialog = await screen.findByRole('dialog', { name: 'Versions of Home' });
    const [now, same, first] = await within(dialog).findAllByRole('listitem');
    expect(now.textContent).toMatch(/Published now.*a@example\.com.*“Calmer”.*Changed: Quote/);
    expect(same.textContent).toMatch(/account is gone.*Says the same/);
    expect(first.textContent).toMatch(/as first written/);

    await user.click(within(first).getByRole('button', { name: 'Compare with now' }));
    expect(first.querySelector('ins')?.textContent).toContain('Old');

    fetchMock.mockResolvedValueOnce(refused('Someone is editing.'));
    await user.click(within(first).getByRole('button', { name: 'Restore to draft' }));
    await within(dialog).findByText('Someone is editing.');
    fetchMock.mockResolvedValueOnce(ok({ page: view({ quote: 'Old quote' }) }));
    await user.click(within(first).getByRole('button', { name: 'Restore to draft' }));
    await screen.findByText('Version 1 is in your draft. Review it to publish.');
    expect(screen.getByRole('textbox', { name: 'Quote' })).toHaveValue('Old quote');
  });

  it('says when the versions do not load', async () => {
    fetchMock.mockResolvedValueOnce(refused('No history today.'));
    const user = open();
    await user.click(button('Versions'));
    expect((await screen.findByRole('alert')).textContent).toBe('No history today.');
  });

  it('discards only after asking', async () => {
    const user = open(view({ headline: 'Draft' }, 6));
    await user.click(button('Discard draft'));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Keep the draft' })
    );
    expect(calls()).toEqual([]);

    await user.click(button('Discard draft'));
    fetchMock.mockResolvedValueOnce(ok({ page: view() }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard draft' })
    );
    await screen.findByText('Draft discarded. This is what is published.');
    expect(calls()[0].url).toBe('/api/v1/admin/app/pages/home/draft?draftVersion=6');
    // The button that opened it has gone with the draft.
    await waitFor(() => expect(button('Versions')).toHaveFocus());
    expect(headline()).toHaveValue(HOME.headline);
  });

  it('switches between a computer and a phone, and says where borrowed words are', async () => {
    const user = open();
    await user.click(button('Phone'));
    expect(screen.getByTestId('canvas').dataset.screen).toBe('phone');
    act(() => canvas.props!.onBorrowed('journey'));
    expect(screen.getAllByRole('link', { name: /The journey/ })).toHaveLength(2);
    // Invalid nesting: React throws the server's page away to repair it.
    expect(document.querySelector('p div, p ul, p p')).toBeNull();
    act(() => canvas.props!.onActive('quote'));
    expect(canvas.props?.active).toBe('quote');
  });

  it('shows the reader’s name as [First Name], never the merge field', () => {
    open(
      { id: 'welcome_email', revision: 1, published: published('welcome_email'), draft: null },
      'welcome_email'
    );
    const greeting = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Greeting' });
    expect(greeting.value).toContain('[First Name]');
    expect(greeting.value).not.toContain('{{');
  });
});
