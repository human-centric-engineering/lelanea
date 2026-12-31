// @vitest-environment happy-dom

/**
 * Keeping a draft through leaving, reloading and answers that come late
 * (f-page-editor t-200). The screen around it is `page-editor.test.tsx`.
 */

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { draftsKept, SAVE_AFTER_MS, SAVE_GAP_MS } from '@/components/app/admin/drafts/use-draft';
import { usePageDraft } from '@/components/app/admin/pages/use-page-draft';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import { pageDefinition } from '@/lib/app/content/page-definitions';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const HOME = buildPagesSeed().find((page) => page.id === 'home')!.words;
const view = (headline: string | null, version = 1): PageEditorView => ({
  id: 'home',
  revision: 3,
  published: HOME,
  draft:
    headline === null
      ? null
      : {
          id: 'draft-1',
          version,
          words: { ...HOME, headline },
          updatedAt: new Date('2026-12-30T10:00:00Z'),
          editorEmail: null,
          behind: false,
        },
});

const answerOf = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const ok = (page: PageEditorView) => answerOf(200, { success: true, data: { page } });
const refusal = () =>
  answerOf(409, {
    success: false,
    error: { code: 'CONFLICT', message: 'Moved.', details: { reason: 'draft_moved' } },
  });

const put = vi.fn<(headline: string) => Promise<Response>>();
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));

beforeEach(() => {
  vi.useFakeTimers();
  put.mockReset();
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    if (init.method !== 'PUT') return Promise.resolve(answerOf(500, {}));
    const body = typeof init.body === 'string' ? init.body : '{}';
    return put((JSON.parse(body) as { words: Record<string, string> }).words.headline);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

function start(initial = view(null)) {
  const page = pageDefinition('home')!;
  return renderHook(() => usePageDraft(page, initial));
}

/** Type, and let the pause pass so the save is sent. */
async function typeAndSend(hook: ReturnType<typeof start>, headline: string) {
  act(() => hook.result.current.type('headline', headline));
  await act(() => vi.advanceTimersByTimeAsync(SAVE_AFTER_MS));
}

describe('saving while typing', () => {
  it('spaces saves out, and saves the newest words at once when asked', async () => {
    const hook = start();
    put.mockResolvedValueOnce(ok(view('One')));
    await typeAndSend(hook, 'One');
    await typeAndSend(hook, 'Two');
    expect(put.mock.calls).toEqual([['One']]);

    put.mockResolvedValueOnce(ok(view('Two', 2)));
    await act(() => vi.advanceTimersByTimeAsync(SAVE_GAP_MS));
    expect(put.mock.calls).toEqual([['One'], ['Two']]);

    act(() => hook.result.current.type('headline', 'Three'));
    put.mockResolvedValueOnce(ok(view('Three', 3)));
    await act(async () => void (await hook.result.current.flush()));
    expect(put.mock.calls).toEqual([['One'], ['Two'], ['Three']]);
  });

  it('sends the same words once, even if the server kept them differently', async () => {
    const hook = start();
    put.mockImplementation(() => Promise.resolve(ok(view('Kept another way'))));
    await typeAndSend(hook, 'One');
    await act(() => vi.advanceTimersByTimeAsync(SAVE_GAP_MS));
    expect(put.mock.calls).toEqual([['One']]);
    expect(hook.result.current.status).toBe('saved');
  });
});

describe('words that publishing would put right', () => {
  const stored = { ...view(null), published: { ...HOME, headline: 'Dear [first name]' } };

  it('can be published as they are, and looking at them saves nothing', async () => {
    const looked = start(stored);
    expect(looked.result.current.correctable).toBe(true);
    const leave = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(false);
    looked.unmount();
    await settle();
    expect(put).not.toHaveBeenCalled();

    const hook = start(stored);
    put.mockResolvedValueOnce(ok({ ...view('Dear {{first_name}}'), published: stored.published }));
    await act(async () => void (await hook.result.current.flush()));
    expect(put).toHaveBeenCalledTimes(1);
    expect(hook.result.current.correctable).toBe(false);
  });

  it('is not said of words that are right', () => {
    expect(start().result.current.correctable).toBe(false);
  });
});

describe('stopping, to show the latest words', () => {
  it('waits for the save in flight, and sends nothing typed after it', async () => {
    let answer!: (response: Response) => void;
    put.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const hook = start();
    await typeAndSend(hook, 'One');
    act(() => hook.result.current.type('headline', 'One two'));

    let stopped = false;
    const stopping = hook.result.current.stop().then(() => (stopped = true));
    await settle();
    expect(stopped).toBe(false);

    await act(async () => {
      answer(ok(view('One')));
      await stopping;
      await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS * 2);
    });
    expect(put.mock.calls).toEqual([['One']]);
  });

  it('goes on saving when the latest could not be read', async () => {
    const hook = start();
    act(() => hook.result.current.type('headline', 'Mine'));
    await act(() => hook.result.current.stop());
    put.mockResolvedValueOnce(ok(view('Mine')));
    await act(async () => void (await hook.result.current.flush()));
    expect(put.mock.calls).toEqual([['Mine']]);
    expect(hook.result.current.status).toBe('saved');
  });

  it('changes nothing for a save answered after the page was replaced', async () => {
    let answer!: (response: Response) => void;
    put.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const hook = start();
    await typeAndSend(hook, 'Old words');
    act(() => hook.result.current.accept(view('The latest', 7)));
    await act(async () => answer(ok(view('Old words', 2))));

    expect(hook.result.current.view.draft).toMatchObject({ version: 7 });
    expect(hook.result.current.words.headline).toBe('The latest');
    expect(hook.result.current.status).toBe('saved');

    // Nor does a late refusal stop the saving of what is typed next.
    put.mockResolvedValueOnce(ok(view('Next', 8)));
    await act(() => vi.advanceTimersByTimeAsync(SAVE_GAP_MS));
    await typeAndSend(hook, 'Next');
    expect(put).toHaveBeenLastCalledWith('Next');
    expect(hook.result.current.view.draft).toMatchObject({ version: 8 });
  });
});

describe('leaving by a link inside the admin', () => {
  const click = (init: MouseEventInit = {}, attributes = '') => {
    document.body.innerHTML = `<a href="/admin/app/pages" ${attributes}><b>All pages</b></a>`;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    const link = document.querySelector('a')!;
    const followed = vi.fn((clicked: Event) => clicked.preventDefault());
    link.addEventListener('click', followed);
    document.querySelector('b')!.dispatchEvent(event);
    return followed.mock.calls.length > 0;
  };

  it('saves on the way out, also after a save that failed', async () => {
    put.mockRejectedValueOnce(new Error('offline'));
    const hook = start();
    await typeAndSend(hook, 'Not saved yet');
    expect(hook.result.current.status).toBe('failed');

    let answer!: (response: Response) => void;
    put.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    hook.unmount();
    expect(put.mock.calls).toEqual([['Not saved yet'], ['Not saved yet']]);

    // Whoever reads the pages next can wait for it.
    let kept = false;
    const waiting = draftsKept().then(() => (kept = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(kept).toBe(false);
    answer(ok(view('Not saved yet')));
    await waiting;
  });

  it.each([
    ['nothing was typed', async () => {}],
    [
      'the save was refused',
      async (hook: ReturnType<typeof start>) => {
        put.mockResolvedValueOnce(refusal());
        await typeAndSend(hook, 'Refused');
      },
    ],
  ])('sends nothing on the way out when %s', async (_when, before) => {
    const hook = start();
    await before(hook);
    put.mockClear();
    hook.unmount();
    expect(put).not.toHaveBeenCalled();
  });

  it.each([
    ['failed', () => Promise.reject(new Error('offline'))],
    ['was refused', () => Promise.resolve(refusal())],
  ])('asks first when the last save %s, and stays if told to', async (_how, answer) => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    put.mockImplementationOnce(answer);
    const hook = start();

    act(() => hook.result.current.type('headline', 'Mine'));
    expect(click()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(SAVE_AFTER_MS));
    expect(click()).toBe(false);
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/not saved/));
    confirm.mockReturnValue(true);
    expect(click()).toBe(true);

    // Opening another tab does not leave this one.
    confirm.mockClear();
    expect(click({ metaKey: true })).toBe(true);
    expect(click({}, 'target="_blank"')).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });
});
