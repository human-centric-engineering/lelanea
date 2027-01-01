// @vitest-environment happy-dom

/** Reading and writing words in a previewed page (f-page-editor t-200). */

import { beforeEach, describe, expect, it } from 'vitest';

import {
  borrowedFrom,
  fieldElementOf,
  fieldElements,
  insertPlainText,
  joinToPrevious,
  prepareHtml,
  readField,
  splitParagraph,
  writeField,
} from '@/components/app/admin/pages/page-dom';
import { DEFAULT_THEME } from '@/lib/theme';
import { diffWords } from '@/components/app/admin/drafts/word-diff';

const INTRO = { key: 'intro', shape: 'text' } as const;

beforeEach(() => {
  document.body.innerHTML = `
    <h1 data-page-field="headline">One <strong>bold</strong> line</h1>
    <p class="lede" data-page-field="intro">First<br>and second line</p>
    <p class="lede" data-page-field="intro">Next paragraph</p>
    <section data-page-borrowed="journey"><i id="in">x</i></section>`;
});

function caret(node: Node, offset: number, end = offset) {
  const range = document.createRange();
  range.setStart(node, offset);
  range.setEnd(node, end);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

describe('prepareHtml', () => {
  it('takes the scripts out and leaves the page', () => {
    const html = prepareHtml(
      '<html><head><meta http-equiv="refresh" content="0"><link rel="preload" as="script" href="/a.js"></head><body><p>Kept</p><script>run()</script></body></html>'
    );
    expect(html).toContain('<p>Kept</p>');
    expect(html).toContain('data-page-field');
    expect(html).not.toMatch(/<script|run\(\)|refresh|a\.js/);
  });

  it('shows the default theme, which a script it took out would have set', () => {
    const doc = new DOMParser().parseFromString(
      prepareHtml('<html class="fonts"><body></body></html>'),
      'text/html'
    );
    expect([...doc.documentElement.classList]).toEqual(['fonts', DEFAULT_THEME]);
  });
});

describe('prepareHtml, on a button', () => {
  it('draws one that holds a field as a plain box, since words cannot be typed in a button', () => {
    const html = prepareHtml(
      '<button class="pill"><span data-page-field="button">Begin</span></button><button>Mute</button>'
    );
    expect(html).toContain('<div class="pill"');
    expect(html).toContain('<span data-page-field="button">Begin</span></div>');
    expect(html.match(/<button/g)).toHaveLength(1);
  });
});

describe('prepareHtml, on colour', () => {
  it('outlines the words in the admin’s own colours, which a page or an email may not have', () => {
    const root = document.documentElement.style;
    root.setProperty('--color-primary', 'rebeccapurple');
    root.setProperty('--color-destructive', 'crimson');
    const html = prepareHtml('<p>Email</p>');
    root.removeProperty('--color-primary');
    root.removeProperty('--color-destructive');
    expect(html).toContain('solid color-mix(in srgb, rebeccapurple 100%, transparent)');
    expect(html).toMatch(/\[data-over\] \{ outline-color: color-mix\(in srgb, crimson/);
    expect(html).not.toContain('var(');
  });
});

describe('prepareHtml, by keyboard', () => {
  it('leaves no stop at a control that does nothing in the preview', () => {
    const html = prepareHtml('<a href="/x">Link</a><button>Go</button><input>');
    expect(html.match(/tabindex="-1"/g)).toHaveLength(3);
  });
});

describe('prepareHtml, on the dotted lotus', () => {
  it('says it is not running, so the flat flower and its words show', () => {
    const html = prepareHtml('<div id="lotus"><img src="/l.svg"><canvas></canvas></div>');
    expect(html).toContain('<div id="lotus" data-lit="false">');
  });
});

describe('reading and writing', () => {
  it('reads bold, line breaks and paragraphs as they are stored', () => {
    expect(readField(document, 'headline')).toBe('One **bold** line');
    expect(readField(document, 'intro')).toBe('First\nand second line\n\nNext paragraph');
  });

  it.each(['One', 'One\n\nTwo\n\nThree **bold** words', 'A line\nbroken', ''])(
    'writes %j so that it reads back the same',
    (words) => {
      expect(writeField(document, INTRO, words)).toBe(true);
      expect(readField(document, 'intro')).toBe(words);
      expect(fieldElements(document, 'intro').every((p) => p.className === 'lede')).toBe(true);
    }
  );

  it('keeps bold across a line break as bold on each line, which reads back the same', () => {
    const [headline] = fieldElements(document, 'headline');
    headline.innerHTML = 'Now <strong>one<br>two</strong> end';
    const read = readField(document, 'headline');
    expect(read).toBe('Now **one**\n**two** end');
    writeField(document, { key: 'headline', shape: 'text' }, read);
    expect(headline.querySelectorAll('strong')).toHaveLength(2);
    expect(headline.textContent).not.toContain('*');
  });

  it('writes words as text, never as markup', () => {
    writeField(document, INTRO, '<img src=x> & **<b>x</b>**');
    expect(document.querySelector('img')).toBeNull();
    expect(readField(document, 'intro')).toBe('<img src=x> & **<b>x</b>**');
  });

  it('says when the page has nowhere for them', () => {
    expect(writeField(document, { key: 'search_title', shape: 'line' }, 'x')).toBe(false);
  });

  it('finds the field, or the borrowed part, an event happened in', () => {
    const [headline] = fieldElements(document, 'headline');
    expect(fieldElementOf(headline.querySelector('strong'))).toBe(headline);
    expect(fieldElementOf(document.body)).toBeNull();
    expect(fieldElementOf(null)).toBeNull();
    expect(borrowedFrom(document.querySelector('#in'))).toBe('journey');
    expect(borrowedFrom(headline)).toBeNull();
  });
});

describe('typing', () => {
  it('Enter splits a paragraph at the caret', () => {
    const [, second] = fieldElements(document, 'intro');
    caret(second.firstChild!, 4);
    splitParagraph(second);
    expect(readField(document, 'intro')).toBe('First\nand second line\n\nNext\n\n paragraph');
  });

  it('Backspace at the start joins a paragraph to the one before, and nowhere else', () => {
    const [first, second] = fieldElements(document, 'intro');
    caret(second.firstChild!, 3);
    expect(joinToPrevious(second)).toBe(false);
    caret(first.firstChild!, 0);
    expect(joinToPrevious(first)).toBe(false);
    caret(second.firstChild!, 0);
    expect(joinToPrevious(second)).toBe(true);
    expect(readField(document, 'intro')).toBe('First\nand second lineNext paragraph');
  });

  it('Enter at the end leaves an empty paragraph with a line to type on', () => {
    const [, second] = fieldElements(document, 'intro');
    caret(second.firstChild!, 'Next paragraph'.length);
    splitParagraph(second);
    const added = fieldElements(document, 'intro')[2];
    expect(added.innerHTML).toMatch(/^<br\/?>$/);
    // Empty paragraphs are not words.
    expect(readField(document, 'intro')).toBe('First\nand second line\n\nNext paragraph');

    // And Backspace there takes it away again.
    caret(added, 0);
    expect(joinToPrevious(added)).toBe(true);
    expect(fieldElements(document, 'intro')).toHaveLength(2);
  });

  it('Backspace over a selection deletes it, and does not join', () => {
    const [, second] = fieldElements(document, 'intro');
    caret(second.firstChild!, 0, 4);
    expect(joinToPrevious(second)).toBe(false);
  });

  it('does nothing when there is no caret', () => {
    document.getSelection()!.removeAllRanges();
    const [first] = fieldElements(document, 'intro');
    splitParagraph(first);
    insertPlainText(document, INTRO, 'Lost');
    expect(readField(document, 'intro')).toBe('First\nand second line\n\nNext paragraph');
  });

  it('reads the blocks a browser makes of Enter, and the spaces it hardens', () => {
    const [headline] = fieldElements(document, 'headline');
    headline.innerHTML = 'One&nbsp;line<div>Two<strong> </strong></div>';
    expect(readField(document, 'headline')).toBe('One line\nTwo ');
  });

  it('pastes the words, on one line where the field is one line', () => {
    const [headline] = fieldElements(document, 'headline');
    caret(headline.firstChild!, 0, 3);
    insertPlainText(document, { shape: 'line' }, 'Two\r\nlines');
    expect(readField(document, 'headline')).toBe('Two lines **bold** line');

    const [, second] = fieldElements(document, 'intro');
    caret(second.firstChild!, 0, 4);
    insertPlainText(document, INTRO, 'A\n\nB');
    expect(readField(document, 'intro')).toBe('First\nand second line\n\nA\n\nB paragraph');
  });
});

describe('diffWords', () => {
  it('keeps what is shared and marks the rest', () => {
    expect(diffWords('a warm welcome', 'a very warm hello')).toEqual([
      { kind: 'same', text: 'a ' },
      { kind: 'added', text: 'very ' },
      { kind: 'same', text: 'warm ' },
      { kind: 'removed', text: 'welcome' },
      { kind: 'added', text: 'hello' },
    ]);
    // Rewritten outright: one phrase for another, not word by word.
    expect(diffWords('All of this', 'Something quite new')).toEqual([
      { kind: 'removed', text: 'All of this' },
      { kind: 'added', text: 'Something quite new' },
    ]);
    expect(diffWords('', 'new')).toEqual([{ kind: 'added', text: 'new' }]);
    expect(diffWords('same', 'same')).toEqual([{ kind: 'same', text: 'same' }]);
  });
});
