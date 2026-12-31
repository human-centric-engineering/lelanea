// @vitest-environment happy-dom

/**
 * Typing on the page itself (f-page-editor t-200): what each keystroke reports,
 * and what is written back. The frame is stood in for by a document of its own.
 */

import { act, render } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const frame = vi.hoisted(() => ({ doc: null as Document | null }));
vi.mock('@/components/app/admin/pages/page-frame', () => ({
  PageFrame: ({ frameRef, onReady }: { frameRef: { current: unknown }; onReady: () => void }) => {
    useEffect(() => {
      frameRef.current = { contentDocument: frame.doc };
      onReady();
    }, [frameRef, onReady]);
    return null;
  },
}));

import { PageCanvas, type PageCanvasProps } from '@/components/app/admin/pages/page-canvas';
import { fieldElements } from '@/components/app/admin/pages/page-dom';
import { pageDefinition } from '@/lib/app/content/page-definitions';

const page = pageDefinition('home')!;
const words = {
  ...Object.fromEntries(page.fields.map((field) => [field.key, 'Words'])),
  headline: 'The headline',
  intro: 'One\n\nTwo',
};

const props = (over: Partial<PageCanvasProps> = {}): PageCanvasProps => ({
  page,
  screen: 'computer',
  words,
  active: null,
  accepted: 0,
  over: new Set(),
  onType: vi.fn(),
  onActive: vi.fn(),
  onBorrowed: vi.fn(),
  ...over,
});

const at = (key: string, index = 0) => fieldElements(frame.doc!, key)[index];
const fire = (element: Element, event: Event) => {
  act(() => void element.dispatchEvent(event));
  return event;
};
const bubbling = { bubbles: true, cancelable: true };

function caret(node: Node, offset: number) {
  const range = frame.doc!.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  const selection = frame.doc!.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

beforeEach(() => {
  // The test's own document, so selection and focus work as in a frame.
  document.body.innerHTML = `
    <h1 data-page-field="headline">The headline</h1>
    <p data-page-field="intro">One</p><p data-page-field="intro">Two</p>
    <a href="/lelanea">Link</a>
    <section data-page-borrowed="journey"><span id="tier">Tier</span></section>`;
  frame.doc = document;
});

describe('PageCanvas', () => {
  it('makes every marked paragraph a named box to type in', () => {
    render(<PageCanvas {...props()} />);
    for (const element of [at('headline'), at('intro'), at('intro', 1)]) {
      expect(element.contentEditable).toBe('true');
      expect(element.getAttribute('role')).toBe('textbox');
    }
    expect(at('headline').getAttribute('aria-label')).toBe('Headline');
  });

  it('reports a field whole as it is typed in', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    at('intro', 1).textContent = 'Two more';
    fire(at('intro', 1), new InputEvent('input', bubbling));
    expect(given.onType).toHaveBeenCalledWith('intro', 'One\n\nTwo more');
  });

  it('Enter starts a paragraph in text, and does nothing in a single line', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    caret(at('headline').firstChild!, 3);
    const inLine = fire(
      at('headline'),
      new KeyboardEvent('keydown', { key: 'Enter', ...bubbling })
    );
    expect(inLine.defaultPrevented).toBe(true);
    expect(given.onType).not.toHaveBeenCalled();

    caret(at('intro').firstChild!, 2);
    fire(at('intro'), new KeyboardEvent('keydown', { key: 'Enter', ...bubbling }));
    expect(given.onType).toHaveBeenLastCalledWith('intro', 'On\n\ne\n\nTwo');
  });

  it('Backspace joins two paragraphs only at the start of one', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    const backspace = () => new KeyboardEvent('keydown', { key: 'Backspace', ...bubbling });
    caret(at('intro', 1).firstChild!, 2);
    expect(fire(at('intro', 1), backspace()).defaultPrevented).toBe(false);
    expect(given.onType).not.toHaveBeenCalled();

    caret(at('intro', 1).firstChild!, 0);
    expect(fire(at('intro', 1), backspace()).defaultPrevented).toBe(true);
    expect(given.onType).toHaveBeenLastCalledWith('intro', 'OneTwo');
  });

  it('leaves the keys alone while a character is being composed', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    caret(at('intro').firstChild!, 1);
    const composing = new KeyboardEvent('keydown', { key: 'Enter', ...bubbling });
    Object.defineProperty(composing, 'isComposing', { value: true });
    expect(fire(at('intro'), composing).defaultPrevented).toBe(false);
    expect(given.onType).not.toHaveBeenCalled();
  });

  it('pastes the words without their formatting, and nothing outside a field', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    const paste = (text: string) =>
      Object.assign(new Event('paste', bubbling), {
        clipboardData: { getData: (type: string) => (type === 'text/plain' ? text : '<b>x</b>') },
      });
    caret(at('headline').firstChild!, 0);
    expect(fire(at('headline'), paste('Now\n')).defaultPrevented).toBe(true);
    expect(given.onType).toHaveBeenLastCalledWith('headline', 'Now The headline');

    expect(fire(frame.doc!.querySelector('#tier')!, paste('No')).defaultPrevented).toBe(false);
    expect(given.onType).toHaveBeenCalledTimes(1);
  });

  it('does not count moving between two paragraphs of a field as leaving it', () => {
    render(<PageCanvas {...props()} />);
    at('intro').innerHTML = 'One <i>more</i>';
    fire(at('intro'), new FocusEvent('focusout', { ...bubbling, relatedTarget: at('intro', 1) }));
    expect(at('intro').innerHTML).toBe('One <i>more</i>');
  });

  it('does not say words are shared when a field of the page was clicked', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    fire(at('headline'), new MouseEvent('click', bubbling));
    expect(given.onBorrowed).not.toHaveBeenCalled();
  });

  it('writes in a change made in the list, and marks what is active or too long', () => {
    const { rerender } = render(<PageCanvas {...props()} />);
    rerender(
      <PageCanvas
        {...props({
          words: { ...words, intro: 'One\n\nTwo\n\nThree' },
          active: 'headline',
          over: new Set(['intro']),
        })}
      />
    );
    expect(fieldElements(frame.doc!, 'intro').map((p) => p.textContent)).toEqual([
      'One',
      'Two',
      'Three',
    ]);
    expect(at('intro', 2).contentEditable).toBe('true');
    expect(at('intro').hasAttribute('data-over')).toBe(true);
    expect(at('headline').hasAttribute('data-active')).toBe(true);
  });

  it('follows no link, and says where borrowed words are edited', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    const link = fire(frame.doc!.querySelector('a')!, new MouseEvent('click', bubbling));
    expect(link.defaultPrevented).toBe(true);
    fire(frame.doc!.querySelector('#tier')!, new MouseEvent('click', bubbling));
    expect(given.onBorrowed).toHaveBeenCalledWith('journey');
  });

  it('says which field was entered, and tidies it on the way out', () => {
    const given = props();
    render(<PageCanvas {...given} />);
    fire(at('headline'), new FocusEvent('focusin', bubbling));
    expect(given.onActive).toHaveBeenCalledWith('headline');
    at('headline').innerHTML = 'Pasted <i>italic</i><br>break';
    fire(at('headline'), new FocusEvent('focusout', bubbling));
    expect(at('headline').innerHTML).toBe('Pasted italic break');
  });

  it('replaces the words of the field being typed in only when newer ones were taken', () => {
    const { rerender } = render(<PageCanvas {...props()} />);
    act(() => at('headline').focus());

    const theirs = { ...words, headline: 'Someone else’s headline' };
    rerender(<PageCanvas {...props({ words: theirs })} />);
    expect(at('headline').textContent).toBe('The headline');

    rerender(<PageCanvas {...props({ words: theirs, accepted: 1 })} />);
    expect(at('headline').textContent).toBe('Someone else’s headline');
  });

  it('leaves the words and the caret alone when it is the window that lost focus', () => {
    render(<PageCanvas {...props()} />);
    act(() => at('headline').focus());
    at('headline').innerHTML = 'Half a <b>word</b> ';
    const typing = at('headline').firstChild;
    expect(document.activeElement).toBe(at('headline'));
    fire(at('headline'), new FocusEvent('focusout', bubbling));
    expect(at('headline').firstChild).toBe(typing);
    expect(at('headline').innerHTML).toBe('Half a <b>word</b> ');
  });

  it('shows the reader’s name as it is typed, however it was written', () => {
    const { rerender } = render(<PageCanvas {...props()} />);
    at('intro').textContent = 'Hello, [first name].';
    fire(at('intro'), new FocusEvent('focusout', bubbling));
    expect(at('intro').textContent).toBe('Hello, [First Name].');

    rerender(
      <PageCanvas {...props({ words: { ...words, headline: 'Welcome, {{first_name}}' } })} />
    );
    expect(at('headline').textContent).toBe('Welcome, [First Name]');
  });

  it('follows the list by scrolling the frame, and nothing around it', () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const scrollIntoView = vi.fn();
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    const { rerender } = render(<PageCanvas {...props()} />);
    at('intro').scrollIntoView = scrollIntoView;
    at('intro').getBoundingClientRect = () => ({ top: 2000, height: 40 }) as DOMRect;
    rerender(<PageCanvas {...props({ active: 'intro' })} />);
    expect(scrollBy).toHaveBeenCalledWith(0, 2020 - window.innerHeight / 2);
    expect(scrollIntoView).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
