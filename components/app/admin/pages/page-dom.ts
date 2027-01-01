/**
 * Finding, reading and writing a page's words in its preview (f-page-editor
 * t-200). Plain DOM, no React: the preview is the real page's HTML in a frame,
 * and its words are edited where they stand.
 *
 * Each paragraph of a field is one element marked `data-page-field="<key>"`
 * (`lib/app/content/page-preview.ts`). `**bold**` is a `<strong>` there and a
 * single line break is a `<br>`, as `PageText` draws them.
 *
 * Nodes in a frame belong to another window, so nothing here uses `instanceof`.
 */

import { DEFAULT_THEME } from '@/lib/theme';
import type { PageField } from '@/lib/app/content/page-definitions';
import { linesOf, paragraphsOf } from '@/lib/app/content/page-definitions';

const FIELD = 'data-page-field';

/**
 * How the preview shows what can be edited, and holds the page still.
 *
 * The outlines are the admin's colours, read from the admin's own stylesheet as
 * it is now: a page in the frame has the site's tokens, and an email has none.
 */
function editorStyle(): string {
  const tokens = getComputedStyle(document.documentElement);
  const ink = (token: string, strength = 100) =>
    `color-mix(in srgb, ${tokens.getPropertyValue(token).trim()} ${strength}%, transparent)`;
  return `
  *, *::before, *::after { animation: none !important; transition: none !important; }
  html { scroll-behavior: auto !important; }
  a, button { cursor: default; }
  [${FIELD}] { cursor: text; outline: 1.5px dashed ${ink('--color-primary', 60)}; outline-offset: 5px; border-radius: 3px; min-height: 1em; }
  [${FIELD}]:hover { outline-color: ${ink('--color-primary')}; }
  [${FIELD}]:focus, [${FIELD}][data-active] { outline: 2.5px solid ${ink('--color-primary')}; background: ${ink('--color-primary', 8)}; }
  [${FIELD}][data-over] { outline-color: ${ink('--color-destructive')}; }
  [data-page-borrowed] { cursor: help; }
  [data-page-borrowed]:hover { outline: 1.5px dashed ${ink('--color-muted-foreground', 80)}; outline-offset: -4px; }
`;
}

/**
 * The page's HTML, ready to be a frame's `srcdoc`: without its scripts, so it
 * cannot re-render over what is being typed, and with the editor's marks.
 */
export function prepareHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc
    .querySelectorAll('script, noscript, link[as="script"], meta[http-equiv]')
    .forEach((element) => element.remove());
  // One of those scripts sets the theme. Without it, show what a new visitor sees.
  doc.documentElement.classList.add(DEFAULT_THEME);
  // Tab moves between the words. The page's own controls do nothing here.
  doc
    .querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')
    .forEach((element) => element.setAttribute('tabindex', '-1'));
  // A browser does not let words be typed inside a button (Space presses it, and
  // some give it no caret), so one that holds a field is drawn as a plain box.
  doc.querySelectorAll('button').forEach((button) => {
    if (!button.querySelector(`[${FIELD}]`)) return;
    const box = doc.createElement('div');
    for (const { name, value } of button.attributes) box.setAttribute(name, value);
    box.append(...button.childNodes);
    button.replaceWith(box);
  });
  // A picture drawn by script, as the archived lotus is, shows its still copy
  // when it is told the script is not running.
  doc.querySelectorAll('canvas').forEach((canvas) => {
    if (canvas.parentElement) canvas.parentElement.dataset.lit = 'false';
  });
  const style = doc.createElement('style');
  style.textContent = editorStyle();
  doc.head.append(style);
  return `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
}

export function fieldElements(doc: Document, key: string): HTMLElement[] {
  return [...doc.querySelectorAll<HTMLElement>(`[${FIELD}="${key}"]`)];
}

/** The marked element an event happened in, if it did. */
export function fieldElementOf(target: EventTarget | null): HTMLElement | null {
  return closest(target, `[${FIELD}]`);
}

export function borrowedFrom(target: EventTarget | null): string | null {
  return closest(target, '[data-page-borrowed]')?.dataset.pageBorrowed ?? null;
}

function closest(target: EventTarget | null, selector: string): HTMLElement | null {
  // The DOM's own types: a target that has `closest` is an element.
  if (!target || !('closest' in target)) return null;
  return (target as Element).closest<HTMLElement>(selector);
}

function serialise(node: Node): string {
  if (node.nodeType === 3) return (node.textContent ?? '').replace(/\u00a0/g, ' ');
  const inner = [...node.childNodes].map(serialise).join('');
  switch (node.nodeName) {
    case 'BR':
      return '\n';
    case 'STRONG':
    case 'B':
      // Bold never runs over a line break in the stored form, so each line has its own.
      return inner
        .split('\n')
        .map((line) => (line.trim() === '' ? line : `**${line}**`))
        .join('\n');
    // What a browser makes of Enter where the editor did not handle it.
    case 'DIV':
    case 'P':
      return `\n${inner}`;
    default:
      return inner;
  }
}

/** What one field says in the page now, in the form it is stored in. */
export function readField(doc: Document, key: string): string {
  return fieldElements(doc, key)
    .map((element) =>
      [...element.childNodes]
        .map(serialise)
        .join('')
        .replace(/^\n+|\n+$/g, '')
    )
    .filter((paragraph) => paragraph.trim() !== '')
    .join('\n\n');
}

function fill(element: HTMLElement, words: string): void {
  const doc = element.ownerDocument;
  element.replaceChildren();
  linesOf(words).forEach((line, index) => {
    if (index > 0) element.append(doc.createElement('br'));
    for (const part of line.split(/(\*\*[^*]+\*\*)/)) {
      if (part === '') continue;
      if (/^\*\*[^*]+\*\*$/.test(part)) {
        const strong = doc.createElement('strong');
        strong.textContent = part.slice(2, -2);
        element.append(strong);
      } else {
        element.append(part);
      }
    }
  });
}

/**
 * Bring one of the page's own elements into view by scrolling the frame, and
 * only the frame. `scrollIntoView` would scroll the screen around it as well,
 * taking the field being typed in out of view on a narrow screen.
 */
export function scrollFrameTo(element: HTMLElement): void {
  const frame = element.ownerDocument.defaultView;
  if (!frame) return;
  const { top, height } = element.getBoundingClientRect();
  frame.scrollBy(0, top + height / 2 - frame.innerHeight / 2);
}

/**
 * Put words into a field's place, adding or removing paragraphs to match.
 * Returns false when the page has nowhere to put them: a field shown off the page.
 */
export function writeField(
  doc: Document,
  field: Pick<PageField, 'key' | 'shape'>,
  words: string
): boolean {
  const elements = fieldElements(doc, field.key);
  if (elements.length === 0) return false;
  const paragraphs = field.shape === 'line' ? [words] : paragraphsOf(words);
  if (paragraphs.length === 0) paragraphs.push('');

  let last = elements[0];
  paragraphs.forEach((paragraph, index) => {
    let element = elements[index];
    if (!element) {
      element = last.cloneNode(false) as HTMLElement;
      last.after(element);
    }
    fill(element, paragraph);
    last = element;
  });
  elements.slice(paragraphs.length).forEach((extra) => extra.remove());
  return true;
}

function placeCaret(element: HTMLElement, offset: number): void {
  const range = element.ownerDocument.createRange();
  range.setStart(element, offset);
  range.collapse(true);
  const selection = element.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Enter: the words after the caret become a paragraph of their own. */
export function splitParagraph(element: HTMLElement): void {
  const doc = element.ownerDocument;
  const selection = doc.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  range.setEnd(element, element.childNodes.length);
  const next = element.cloneNode(false) as HTMLElement;
  next.append(range.extractContents());
  // An empty paragraph needs something to hold its line open for the caret.
  for (const paragraph of [element, next]) {
    if ((paragraph.textContent ?? '') === '') paragraph.replaceChildren(doc.createElement('br'));
  }
  element.after(next);
  next.focus();
  placeCaret(next, 0);
}

/** Backspace at the start of a paragraph: join it to the one before. */
export function joinToPrevious(element: HTMLElement): boolean {
  const doc = element.ownerDocument;
  const key = element.dataset.pageField ?? '';
  const elements = fieldElements(doc, key);
  const previous = elements[elements.indexOf(element) - 1];
  const selection = doc.getSelection();
  if (!previous || !selection || selection.rangeCount === 0) return false;

  const caret = selection.getRangeAt(0);
  if (!caret.collapsed) return false;
  const before = doc.createRange();
  before.setStart(element, 0);
  before.setEnd(caret.startContainer, caret.startOffset);
  if (before.toString() !== '') return false;

  if ((previous.textContent ?? '') === '') previous.replaceChildren();
  const offset = previous.childNodes.length;
  previous.append(...element.childNodes);
  element.remove();
  previous.focus();
  placeCaret(previous, offset);
  return true;
}

/** Paste words only, never the formatting they were copied with. */
export function insertPlainText(
  doc: Document,
  field: Pick<PageField, 'shape'>,
  text: string
): void {
  const selection = doc.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const tidy = text.replace(/\r\n?/g, '\n');
  const lines = field.shape === 'line' ? [tidy.replace(/\s*\n\s*/g, ' ')] : tidy.split('\n');
  const pasted = doc.createDocumentFragment();
  lines.forEach((line, index) => {
    if (index > 0) pasted.append(doc.createElement('br'));
    pasted.append(line);
  });
  range.insertNode(pasted);
  range.collapse(false);
}
