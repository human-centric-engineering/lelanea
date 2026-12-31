// @vitest-environment jsdom

/**
 * The Heart Behind Lelanea, stage 2 of the introduction (f-introduction t-206):
 * one page, four cards, each opening its piece over the page and closing back to
 * the same card.
 *
 * jsdom rather than happy-dom because it keeps a real session history: `back`
 * and `forward` move through entries and fire `popstate`, which is the thing
 * under test. How Next's router treats the same entries was driven in a browser.
 *
 * FORK NOTE — the words asserted are Lelanea's, from the seed.
 */

import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/app/content/document-store', async () =>
  (await import('@/tests/helpers/app/foundational-documents')).fakeDocumentStore()
);

import { Heart } from '@/components/app/onboarding/heart';
import { loadHeart } from '@/components/app/onboarding/heart-view';
import { SHELL_OVERLAY_ATTR } from '@/components/app/shell/use-shell-layout';
import { NO_MARKS } from '@/lib/app/content/page-preview';
import { requireDocument } from '@/lib/app/content/sections';
import { ONBOARDING_READS } from '@/lib/app/onboarding/first-run';
import type { PageWords } from '@/lib/app/content/page-definitions';
import type { HeartPiece } from '@/lib/app/onboarding/heart';
import { fakePageStore } from '@/tests/helpers/app/content-stores';

vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);
vi.mock('@/lib/app/content/admin/page-editor', () => ({ getDraftWords: vi.fn() }));
vi.mock('@/lib/auth/utils', () => ({ hasRole: () => Promise.resolve(false) }));

const onBegin = vi.fn();

async function renderHeart() {
  const words = (await fakePageStore().getPageWords('heart')) as PageWords<'heart'>;
  const content = await loadHeart({ words, marks: NO_MARKS }, 'Maya');
  return render(<Heart content={content} onBegin={onBegin} />);
}

const control = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = () => screen.queryByRole('dialog');
const closed = () => waitFor(() => expect(dialog()).toBeNull());

/** Every control that opens a piece, what it opens, and what the view is headed. */
const PIECES: [string, RegExp | string, HeartPiece][] = [
  ['The Intention', /^The Intention/, 'the_heart_behind_lelanea'],
  ['The Mission', /^The Mission/, 'the_mission'],
  ['Meet Your Guide', /^Meet Your Guide/, 'about_the_creator'],
  ['The Lineage of Lelanea', /^The Lineage of Lelanea/, 'the_lineage_of_lelanea'],
  ['Disclaimer', 'Disclaimer', 'disclaimer'],
  ['Terms of use', 'Terms of use', 'terms_of_use'],
];

beforeEach(() => {
  vi.clearAllMocks();
  fakePageStore().reset();
  // An address of its own per test, with something behind it to fall back to.
  window.history.pushState(null, '', '/before');
  window.history.pushState(null, '', '/app');
});

describe('the page', () => {
  it('shows the four cards in order, each with its line, and the note about Resources', async () => {
    const { container } = await renderHeart();
    expect(
      screen.getByRole('heading', { level: 1, name: 'The Heart Behind Lelanea' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((card) => card.textContent)).toEqual([
      'The Intention The understanding from which Lelanea emerged.',
      'The Mission What we aspire to cultivate.',
      'Meet Your Guide The experiences and work behind Lelanea.',
      'The Lineage of Lelanea The wisdom that informs our exploration.',
    ]);
    expect(
      screen.getByText('These readings are always available to you in Resources.')
    ).toBeInTheDocument();
    // Agreement is the gate's. Nothing here asks for it again.
    expect(container.querySelector('input, form')).toBeNull();
    expect(container.querySelector('[data-page-field]')).toBeNull();
  });

  it('moves on with nothing opened', async () => {
    const user = userEvent.setup();
    await renderHeart();
    await user.click(control('Begin your self-exploration'));
    expect(onBegin).toHaveBeenCalledTimes(1);
  });
});

describe('a piece', () => {
  it.each(PIECES)('%s opens whole, under that name', async (title, button, id) => {
    const user = userEvent.setup();
    await renderHeart();
    await user.click(control(button));
    const view = await screen.findByRole('dialog', { name: title });
    const { blocks } = await requireDocument(id);
    expect(
      view.querySelectorAll('article p, article li, article h3').length
    ).toBeGreaterThanOrEqual(blocks.length);
    const last = blocks.at(-1)!;
    const lastWords = last.type === 'list' ? last.items.at(-1)! : last.text;
    expect(view.textContent).toContain(lastWords.replaceAll('**', ''));
    expect(view).toHaveFocus();
    expect(onBegin).not.toHaveBeenCalled();
  });

  it('covers every read, so a piece added to the list cannot be left out here', () => {
    expect(PIECES.map(([, , id]) => id)).toEqual([
      ...ONBOARDING_READS,
      'disclaimer',
      'terms_of_use',
    ]);
  });

  it.each([
    ['its button', (user: ReturnType<typeof userEvent.setup>) => user.click(control('Back'))],
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['the browser’s Back', async () => act(() => window.history.back())],
  ])('closes with %s, back to its card, in the app', async (_how, close) => {
    const user = userEvent.setup();
    await renderHeart();
    const card = control(/^Meet Your Guide/);
    const focus = vi.spyOn(card, 'focus');
    await user.click(card);
    await screen.findByRole('dialog');
    expect(window.location.hash).toBe('#about_the_creator');

    await close(user);
    await closed();
    await waitFor(() => expect(card).toHaveFocus());
    // The page is where it was left: focus must not scroll it.
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    expect(window.location.pathname + window.location.hash).toBe('/app');
  });

  it('opens again on Forward, and closes again to the same card', async () => {
    const user = userEvent.setup();
    await renderHeart();
    await user.click(control(/^The Mission/));
    act(() => window.history.back());
    await closed();
    act(() => window.history.forward());
    await screen.findByRole('dialog', { name: 'The Mission' });
    await user.keyboard('{Escape}');
    await closed();
    await waitFor(() => expect(control(/^The Mission/)).toHaveFocus());
    expect(window.location.pathname).toBe('/app');
  });

  it('goes back once however often it is told to close', async () => {
    const user = userEvent.setup();
    await renderHeart();
    await user.click(control(/^The Mission/));
    await screen.findByRole('dialog');
    const back = vi.spyOn(window.history, 'back');
    await user.keyboard('{Escape}{Escape}{Escape}');
    await closed();
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/app');

    // And the next one still closes.
    await user.click(control(/^The Mission/));
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await closed();
  });

  it('is open after a reload, and closes without leaving a page it was opened straight onto', async () => {
    window.history.replaceState(null, '', '/app?from=mail#the_mission');
    const user = userEvent.setup();
    await renderHeart();
    await screen.findByRole('dialog', { name: 'The Mission' });
    const back = vi.spyOn(window.history, 'back');
    await user.click(control('Back'));
    await closed();
    expect(back).not.toHaveBeenCalled();
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      '/app?from=mail'
    );
    await waitFor(() => expect(control(/^The Mission/)).toHaveFocus());
  });

  it('keeps Escape from the shell, which closes its own panels on it', async () => {
    const shell = vi.fn();
    document.addEventListener('keydown', shell);
    const user = userEvent.setup();
    await renderHeart();
    await user.click(control(/^The Mission/));
    await screen.findByRole('dialog');
    shell.mockClear();
    await user.keyboard('{Escape}');
    expect(shell).not.toHaveBeenCalled();
    document.removeEventListener('keydown', shell);
  });

  it('stays open while the shell’s opening flower over it is skipped, by press or Escape', async () => {
    window.history.replaceState(null, '', '/app#the_mission');
    const flower = document.createElement('div');
    flower.setAttribute(SHELL_OVERLAY_ATTR, '');
    // As the real one is, over a page the dialog has made inert.
    flower.style.pointerEvents = 'auto';
    document.body.append(flower);
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    const user = userEvent.setup();
    await renderHeart();
    await screen.findByRole('dialog');
    // Radix starts listening for presses outside a tick after it opens.
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));

    await user.click(flower);
    await user.keyboard('{Escape}');
    expect(heard).toHaveBeenCalled();
    expect(dialog()).toBeInTheDocument();
    expect(window.location.hash).toBe('#the_mission');

    // Fading, it is out of the way, and Escape is for the piece again.
    flower.style.pointerEvents = 'none';
    await user.keyboard('{Escape}');
    await closed();
    flower.remove();
    document.removeEventListener('keydown', heard);
  });

  it('says it covers the shell, whose menu would fold on a press in the text', async () => {
    const user = userEvent.setup();
    await renderHeart();
    await user.click(control(/^The Mission/));
    const view = await screen.findByRole('dialog');
    const text = view.querySelector('article p')!;
    expect(text.closest(`[${SHELL_OVERLAY_ATTR}]`)).toBe(view);
  });

  it('ignores an address that names nothing here', async () => {
    window.history.replaceState(null, '', '/app#the_initiation');
    await renderHeart();
    expect(dialog()).toBeNull();
  });

  it('is named by its card as edited, never by its document', async () => {
    fakePageStore().edit('heart', { intention_title: 'Why Lelanea', close_piece: 'Close' });
    const user = userEvent.setup();
    await renderHeart();
    await user.click(control(/^Why Lelanea/));
    const view = await screen.findByRole('dialog', { name: 'Why Lelanea' });
    expect(view.textContent).not.toContain('The Heart Behind Lelanea');
    expect(control('Close')).toBeInTheDocument();
  });
});
