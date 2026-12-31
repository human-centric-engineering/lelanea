// @vitest-environment happy-dom

/**
 * Keeping a reflection as it is written (f-introduction t-208): when it saves,
 * what a save names, what happens when one fails or is refused, and leaving the
 * page. What the surface does with it is `discovery.test.tsx`; what the server
 * does with a save is `reflection-draft-store.test.ts`.
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { put, get } = vi.hoisted(() => ({ put: vi.fn(), get: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/client')>();
  return { ...actual, apiClient: { ...actual.apiClient, put, get } };
});
const loggerMock = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/logging', () => ({ logger: loggerMock }));

import {
  REFLECTION_COPY,
  Reflection,
  type SelfInquiryContent,
} from '@/components/app/onboarding/self-inquiry';
import {
  DRAFT_ROUTE,
  LONGEST_WAIT_MS,
  SAVE_AFTER_MS,
  SAVE_GAP_MS,
  SIGN_OUT_UNSAVED,
  forgetReflections,
  keepBeforeSignOut,
  keepReflections,
} from '@/components/app/onboarding/use-reflection';
import { APIClientError } from '@/lib/api/client';
import {
  MAX_ANSWER_LENGTH,
  MAX_DRAFT_MARKS,
  type DiscoveryAnswer,
  type ReflectionDraft,
  type SaveReflectionDraft,
} from '@/lib/app/onboarding/discovery';

const CONTENT = {
  words: { reflection_label: 'Your reflection', button: 'Save', return_later: 'Later' },
  marks: {},
  privacy: [],
} as unknown as SelfInquiryContent;

const AT = (n: number) => `2027-01-01T10:00:${String(n).padStart(2, '0')}.000Z`;
const stored = (words: string, savedAs: string, at: number): ReflectionDraft => ({
  words,
  savedAs,
  savedAt: AT(at),
});

interface Shown {
  userId?: string;
  keeps?: boolean;
  saved?: DiscoveryAnswer;
  draft?: ReflectionDraft;
  onSave?: (answer: DiscoveryAnswer, read: SaveReflectionDraft['read']) => Promise<void>;
}
const element = ({ userId = 'me', keeps = true, saved, draft, onSave }: Shown = {}) => (
  <Reflection
    userId={userId}
    question={{ id: 'q1', number: 1, text: 'Who?', core: false }}
    saved={saved}
    stored={draft}
    keeps={keeps}
    place={{ place: 1, of: 1 }}
    content={CONTENT}
    moduleName="Self-Inquiry"
    onSave={onSave ?? (() => Promise.resolve())}
  />
);

const box = () => screen.getByLabelText<HTMLTextAreaElement>('Your reflection');
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const sent = (n = -1): SaveReflectionDraft => put.mock.calls.at(n)?.[1].body;
const line = () => screen.getByTestId('reflection-kept').textContent;
const spoken = () => screen.getByRole('status').textContent;
const moved = (current: ReflectionDraft | null) =>
  new APIClientError('Changed on another device.', 'CONFLICT', 409, { current });

/** A save whose answer comes when the test says. */
function slowSave() {
  let land!: (value: unknown) => void;
  let fail!: (error: unknown) => void;
  put.mockReturnValueOnce(
    new Promise((resolve, reject) => {
      land = resolve;
      fail = reject;
    })
  );
  return { land: () => land({ outcome: 'saved', savedAt: AT(30) }), fail };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  get.mockReset().mockResolvedValue({ drafts: {} });
  put.mockReset().mockResolvedValue({ outcome: 'saved', savedAt: AT(30) });
});
afterEach(() => {
  forgetReflections();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('while someone writes', () => {
  it('saves shortly after a pause, and says "saved" only once the server has it', async () => {
    render(element());
    type('Half');
    await wait(SAVE_AFTER_MS - 1);
    expect(put).not.toHaveBeenCalled();
    expect(line()).toBe('');

    const save = slowSave();
    await wait(1);
    expect(sent()).toMatchObject({ userId: 'me', questionId: 'q1', words: 'Half', read: [null] });
    expect(line()).toBe(REFLECTION_COPY.keeping);
    await act(async () => save.land());
    expect(line()).toBe(REFLECTION_COPY.kept);

    type('Half a');
    expect(line()).toBe('');
  });

  it('names the save before, so the next is written over it', async () => {
    render(element());
    type('One');
    await wait(SAVE_AFTER_MS);
    const first = sent().savedAs;
    type('One, two');
    await wait(SAVE_GAP_MS);
    expect(sent().read).toEqual([first]);
  });

  it('never meets the rate limit however steadily someone writes, and never waits long', async () => {
    render(element());
    // A key every 700ms: no pause is ever long enough on its own.
    for (let i = 1; i <= 171; i += 1) {
      type('x'.repeat(i));
      await wait(700);
      if (i * 700 >= LONGEST_WAIT_MS && i * 700 < LONGEST_WAIT_MS + 700) {
        expect(put).toHaveBeenCalled();
      }
    }
    // Two minutes. The app allows 100 a minute, for everything.
    expect(put.mock.calls.length).toBeGreaterThan(8);
    expect(put.mock.calls.length).toBeLessThanOrEqual(30);

    // Short bursts, each followed by a pause.
    put.mockClear();
    for (let i = 1; i <= 50; i += 1) {
      type(`burst ${i}`);
      await wait(1200);
    }
    expect(put.mock.calls.length).toBeLessThanOrEqual(60_000 / SAVE_GAP_MS + 1);
  });

  it('sends nothing for words typed and taken back, and removes a draft that empties', async () => {
    render(element({ saved: { words: 'Answered.' } }));
    type('Answered. ');
    await wait(SAVE_GAP_MS);
    expect(put).not.toHaveBeenCalled();
    type('Answered. More');
    await wait(SAVE_AFTER_MS);
    type('');
    await wait(SAVE_GAP_MS);
    expect(sent().words).toBe('');
    expect(line()).toBe('');
    // What is kept now is nothing.
    type('Again');
    await wait(SAVE_GAP_MS);
    expect(sent().read).toEqual([null]);
  });

  it('is told to a screen reader once, not at every pause', async () => {
    render(element());
    const said = new Set<string | null>();
    const heard: (string | null)[] = [];
    for (const words of ['a', 'ab', 'abc']) {
      type(words);
      await wait(SAVE_GAP_MS);
      if (heard.at(-1) !== spoken()) heard.push(spoken());
      said.add(spoken());
    }
    expect(heard).toEqual([REFLECTION_COPY.keptAsYouWrite]);
    expect(screen.getByTestId('reflection-kept')).toHaveAttribute('aria-hidden', 'true');
  });

  it('keeps nothing in the page editor’s preview', async () => {
    render(element({ keeps: false }));
    type('Trying it');
    await wait(60_000);
    fireEvent(window, new Event('pagehide'));
    expect(put).not.toHaveBeenCalled();
  });
});

describe('when a save fails', () => {
  it('says so, keeps the words, tries again by itself, and logs none of them', async () => {
    put.mockRejectedValueOnce(new Error('offline'));
    render(element());
    type('Half a thought');
    await wait(SAVE_AFTER_MS);
    expect(line()).toBe(REFLECTION_COPY.notKept);
    expect(spoken()).toBe(REFLECTION_COPY.notKept);
    expect(box()).toHaveValue('Half a thought');
    expect(JSON.stringify(loggerMock.warn.mock.calls)).not.toContain('Half a thought');

    await wait(5000);
    expect(put).toHaveBeenCalledTimes(2);
    // The first may have landed with its answer lost, so it is named too.
    expect(sent().read).toEqual([null, sent(0).savedAs]);
    expect(line()).toBe(REFLECTION_COPY.kept);
  });

  it('asks before the page closes only while words cannot be saved', async () => {
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    put.mockRejectedValueOnce(new Error('offline'));
    render(element());
    type('Half');
    expect(leave()).toBe(false);
    await wait(SAVE_AFTER_MS);
    expect(leave()).toBe(true);
    await wait(5000);
    expect(leave()).toBe(false);
  });

  it('does not keep asking for what the server will never take', async () => {
    put.mockRejectedValue(new APIClientError('Not in your set.', 'VALIDATION_ERROR', 400));
    render(element());
    type('Half');
    await wait(120_000);
    expect(put).toHaveBeenCalledTimes(1);
    expect(line()).toBe(REFLECTION_COPY.refused);
  });

  it('offers new terms in another tab, and saves once they are agreed to', async () => {
    put.mockRejectedValueOnce(new APIClientError('Agree.', 'GATE_REQUIRED', 403));
    render(element());
    type('Half');
    await wait(SAVE_AFTER_MS);
    expect(line()).toBe(REFLECTION_COPY.terms);
    expect(screen.getByRole('link', { name: REFLECTION_COPY.openTerms })).toHaveAttribute(
      'target',
      '_blank'
    );
    await wait(5000);
    expect(line()).toBe(REFLECTION_COPY.kept);
  });

  it('names no more marks than the server takes, however long it is offline', async () => {
    put.mockRejectedValue(new Error('offline'));
    render(element({ draft: stored('Before', 'mark-known', 1) }));
    for (let i = 0; i < 30; i += 1) {
      type(`try ${i}`);
      await wait(30_000);
    }
    expect(put.mock.calls.length).toBeGreaterThan(MAX_DRAFT_MARKS);
    expect(sent().read).toHaveLength(MAX_DRAFT_MARKS);
    expect(sent().read[0]).toBe('mark-known');
  });
});

describe('leaving the page', () => {
  const hide = () => fireEvent(window, new Event('pagehide'));

  it('sends what is left at once, in a request that outlives the page, once', async () => {
    render(element());
    type('The last words');
    hide();
    hide();
    expect(put).toHaveBeenCalledTimes(1);
    expect(sent().words).toBe('The last words');
    expect(put.mock.calls[0][1].options).toEqual({ keepalive: true });
  });

  it('names a save still on its way, so the last words are not refused because of it', async () => {
    const first = slowSave();
    render(element());
    type('One');
    await wait(SAVE_AFTER_MS);
    type('One, two');
    hide();
    expect(put).toHaveBeenCalledTimes(2);
    expect(sent().read).toEqual([null, sent(0).savedAs]);

    // The page stayed after all, and the first answer comes last.
    await wait(0);
    expect(line()).toBe(REFLECTION_COPY.kept);
    await act(async () => first.fail(moved(stored('One, two', sent().savedAs, 31))));
    expect(line()).toBe(REFLECTION_COPY.kept);
    type('One, two, three');
    await wait(SAVE_GAP_MS);
    expect(sent().read).toEqual([sent(1).savedAs]);
  });

  it('fits the longest reflection there is in a request that outlives the page', () => {
    render(element());
    type('愛'.repeat(MAX_ANSWER_LENGTH));
    hide();
    expect(put.mock.calls[0][1].options).toEqual({ keepalive: true });
  });

  it('sends words over that size as an ordinary request rather than none', () => {
    render(element());
    // Ten thousand characters that each take six bytes to write.
    type('\u0001'.repeat(MAX_ANSWER_LENGTH));
    hide();
    expect(put.mock.calls[0][1].options).toEqual({ keepalive: false });
  });
});

describe('saves that arrive out of order or go unanswered', () => {
  it('goes on saving after a long time offline, over a save of its own it had not heard of', async () => {
    put.mockRejectedValue(new Error('offline'));
    render(element());
    type('Landed, unheard');
    await wait(SAVE_AFTER_MS);
    const landed = sent().savedAs;
    for (let i = 0; i < 30; i += 1) {
      type(`try ${i}`);
      await wait(30_000);
    }
    expect(sent().read).not.toContain(landed);

    put.mockReset();
    put.mockRejectedValueOnce(moved(stored('Landed, unheard', landed, 1)));
    put.mockResolvedValue({ outcome: 'saved', savedAt: AT(31) });
    let left: Awaited<ReturnType<typeof keepReflections>> | undefined;
    void keepReflections('me', ['q1']).then((id) => (left = id));
    await wait(0);
    expect(left).toBeNull();
    expect(put).toHaveBeenCalledTimes(2);
    expect(sent()).toMatchObject({ words: 'try 29' });
    expect(sent().read).toContain(landed);
    expect(screen.queryByText(REFLECTION_COPY.moved)).toBeNull();
  });

  it('still saves words typed while an older save hung', async () => {
    const hung = slowSave();
    render(element());
    type('One');
    await wait(SAVE_AFTER_MS);
    type('One, two');
    fireEvent(window, new Event('pagehide'));
    await wait(0);
    type('One, two, three');
    await wait(SAVE_GAP_MS);
    expect(put).toHaveBeenCalledTimes(2);
    await act(async () => hung.fail(new Error('timed out')));
    await wait(SAVE_GAP_MS);
    expect(sent().words).toBe('One, two, three');
  });

  it('takes deleted words away again when an older save puts them back', async () => {
    const first = slowSave();
    render(element());
    type('Said, then unsaid');
    await wait(SAVE_AFTER_MS);
    type('');
    put.mockResolvedValue({ outcome: 'removed' });
    fireEvent(window, new Event('pagehide'));
    await wait(0);
    await act(async () => first.land());
    await wait(SAVE_GAP_MS);
    expect(put).toHaveBeenCalledTimes(3);
    expect(sent().words).toBe('');
    expect(sent().read).toContain(sent(0).savedAs);
  });
});

describe('a page reloaded just after typing', () => {
  it('reads what landed after it was drawn, once, before anything is typed', async () => {
    get.mockResolvedValue({ drafts: { q1: stored('Half, and the last of it', 'mark-2', 20) } });
    const page = render(element({ draft: stored('Half', 'mark-1', 1) }));
    await wait(0);
    expect(get).toHaveBeenCalledExactlyOnceWith(DRAFT_ROUTE);
    expect(box()).toHaveValue('Half, and the last of it');
    // Back to it, with the page's own older props.
    page.unmount();
    render(element({ draft: stored('Half', 'mark-1', 1) }));
    await wait(0);
    expect(box()).toHaveValue('Half, and the last of it');
    expect(get).toHaveBeenCalledTimes(1);
    type('Half, and the last of it. More');
    await wait(SAVE_AFTER_MS);
    expect(sent().read).toEqual(['mark-2']);
  });

  it('works without it, and logs no words', async () => {
    get.mockRejectedValue(new Error('near "Half a thought"'));
    render(element({ draft: stored('Half', 'mark-1', 1) }));
    await wait(0);
    expect(box()).toHaveValue('Half');
    expect(JSON.stringify(loggerMock.warn.mock.calls)).not.toContain('Half a thought');
  });
});

describe('signing out', () => {
  it('asks once when something cannot be saved, and the browser does not ask again', async () => {
    const guarded = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirm);
    put.mockRejectedValue(new Error('offline'));
    render(element());
    type('Stuck');
    let may: boolean | undefined;
    await act(async () => (may = await keepBeforeSignOut()));
    expect(confirm).toHaveBeenCalledWith(SIGN_OUT_UNSAVED);
    expect(may).toBe(false);
    expect(guarded()).toBe(true);
    await act(async () => (may = await keepBeforeSignOut()));
    expect(may).toBe(true);
    expect(guarded()).toBe(false);
  });

  it('saves what is typed first, and waits only so long', async () => {
    render(element());
    let done = false;
    await keepBeforeSignOut();
    expect(put).not.toHaveBeenCalled();
    type('The last sentence');
    await act(() => keepBeforeSignOut());
    expect(sent().words).toBe('The last sentence');

    vi.stubGlobal('confirm', () => true);
    slowSave();
    type('The last sentence, stuck');
    void keepBeforeSignOut().then(() => (done = true));
    await wait(2999);
    expect(done).toBe(false);
    await wait(1);
    expect(done).toBe(true);
  });
});

describe('two devices', () => {
  const laptop = stored('From the laptop', 'mark-laptop', 40);

  it('overwrites nothing until the person chooses, then keeps what is here', async () => {
    put.mockRejectedValueOnce(moved(laptop));
    render(element({ draft: stored('Half', 'mark-1', 1) }));
    type('Half, on the phone');
    await wait(SAVE_AFTER_MS);
    expect(screen.getByText(REFLECTION_COPY.moved)).toBeInTheDocument();
    type('Half, on the phone, still');
    await wait(60_000);
    expect(put).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: REFLECTION_COPY.keepHere }));
    await wait(0);
    expect(sent()).toMatchObject({ words: 'Half, on the phone, still', read: ['mark-laptop'] });
    expect(line()).toBe(REFLECTION_COPY.kept);
  });

  it('keeps what is here as new when the other device finished or emptied it', async () => {
    put.mockRejectedValueOnce(moved(null));
    render(element({ draft: stored('Half', 'mark-1', 1) }));
    type('Half, more');
    await wait(SAVE_AFTER_MS);
    expect(screen.queryByText(REFLECTION_COPY.moved)).toBeNull();
    await wait(SAVE_GAP_MS);
    expect(sent()).toMatchObject({ words: 'Half, more', read: [null] });
  });

  it('has nothing to choose when both say the same', async () => {
    put.mockRejectedValueOnce(moved(stored('Same', 'mark-9', 40)));
    render(element());
    type('Same');
    await wait(SAVE_AFTER_MS);
    expect(line()).toBe(REFLECTION_COPY.kept);
    type('Same, and more');
    await wait(SAVE_GAP_MS);
    expect(sent().read).toEqual(['mark-9']);
  });

  it('takes a newer draft the page is given, unless something here is not saved', async () => {
    const { rerender } = render(element({ draft: stored('Half', 'mark-1', 1) }));
    rerender(element({ draft: laptop }));
    expect(box()).toHaveValue('From the laptop');
    // An older page, brought back by the browser.
    rerender(element({ draft: stored('Half', 'mark-1', 1) }));
    expect(box()).toHaveValue('From the laptop');

    type('Typed here');
    rerender(element({ draft: stored('Newer still', 'mark-3', 50) }));
    expect(box()).toHaveValue('Typed here');
  });

  it('shows the answer when another device finished the draft shown here', async () => {
    const { rerender } = render(element({ draft: stored('Half', 'mark-1', 1) }));
    rerender(element({ saved: { words: 'Half, and the whole of it.' } }));
    expect(box()).toHaveValue('Half, and the whole of it.');
    expect(line()).toBe('');
    type('Half, and the whole of it. Changed');
    await wait(SAVE_AFTER_MS);
    expect(sent().read).toEqual([null, 'mark-1']);
  });

  it('shows an answer changed elsewhere when nothing is unfinished here', () => {
    const { rerender } = render(element({ saved: { words: 'One.' } }));
    rerender(element({ saved: { words: 'Two.' } }));
    expect(box()).toHaveValue('Two.');
    type('Two, more');
    rerender(element({ saved: { words: 'Three.' } }));
    expect(box()).toHaveValue('Two, more');
  });
});

describe('saving the answer', () => {
  const submit = () =>
    act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));

  it('waits for a save already sent, and finishes that one too', async () => {
    const first = slowSave();
    const onSave = vi.fn(() => Promise.resolve());
    render(element({ onSave }));
    type('Half');
    await wait(SAVE_AFTER_MS);
    await submit();
    expect(onSave).not.toHaveBeenCalled();
    await act(async () => first.land());
    expect(onSave).toHaveBeenCalledWith({ words: 'Half' }, [sent(0).savedAs]);
    await wait(60_000);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('is too late to choose another device’s words while it is on its way', async () => {
    put.mockRejectedValueOnce(moved(stored('Laptop', 'mark-laptop', 40)));
    render(element({ onSave: () => new Promise(() => undefined) }));
    type('Half');
    await wait(SAVE_AFTER_MS);
    await submit();
    expect(screen.getByRole('button', { name: REFLECTION_COPY.takeOther })).toBeDisabled();
  });

  it('leaves the draft, and goes on keeping it, when the answer fails', async () => {
    render(element({ onSave: () => Promise.reject(new Error('offline')) }));
    type('Half');
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent(REFLECTION_COPY.saveFailed);
    expect(put).not.toHaveBeenCalled();
    await wait(SAVE_AFTER_MS);
    expect(sent().words).toBe('Half');
  });
});

describe('whose words they are', () => {
  it('shows one person’s to nobody else, and goes on saving them as theirs', async () => {
    const mine = render(element());
    type('Mine');
    mine.unmount();
    render(element({ userId: 'someone-else' }));
    expect(box()).toHaveValue('');
    await wait(SAVE_AFTER_MS);
    // Signed in or not by now, it names its own person, and the server refuses it.
    expect(sent()).toMatchObject({ userId: 'me', words: 'Mine' });
    expect(await keepReflections('someone-else', ['q1'])).toBeNull();
  });
});
