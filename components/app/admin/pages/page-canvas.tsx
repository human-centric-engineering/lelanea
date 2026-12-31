'use client';

/**
 * A page whose words are typed where they stand (f-page-editor t-200).
 *
 * The words live in the editor's state. Typing here reports each field as it
 * changes; a change made anywhere else (the list, a restore, a discard) is
 * written into the page, except into the field being typed in, whose caret
 * would jump.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  borrowedFrom,
  fieldElementOf,
  fieldElements,
  insertPlainText,
  joinToPrevious,
  readField,
  scrollFrameTo,
  splitParagraph,
  writeField,
} from '@/components/app/admin/pages/page-dom';
import { PageFrame, type Screen } from '@/components/app/admin/pages/page-frame';
import type { PageDefinition, PageField } from '@/lib/app/content/page-definitions';
import { tidyWords, typedText, type StoredWords } from '@/lib/app/content/page-words';

export interface PageCanvasProps {
  page: PageDefinition;
  screen: Screen;
  words: StoredWords;
  /**
   * Changes when the words were replaced from the server. They are then written
   * into every field, the one being typed in too: its old words would otherwise
   * be reported, and saved over the newer ones, at the next key.
   */
  accepted: number;
  /** The field being worked on, here or in the list. */
  active: string | null;
  /** Fields whose words outgrow their place. */
  over: ReadonlySet<string>;
  onType: (key: string, words: string) => void;
  onActive: (key: string) => void;
  /** Someone clicked words this page shows and does not own. */
  onBorrowed: (collection: string) => void;
  className?: string;
}

/** A field's words as the page shows them: tidied, with the reader's name as it is typed. */
function shown(field: PageField, words: string): string {
  return typedText(tidyWords(field, words));
}

export function PageCanvas({
  page,
  screen,
  words,
  accepted,
  active,
  over,
  onType,
  onActive,
  onBorrowed,
  className,
}: PageCanvasProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [frameDoc, setFrameDoc] = useState<Document | null>(null);
  const onReady = useCallback(() => setFrameDoc(frameRef.current?.contentDocument ?? null), []);

  // The listeners are attached once per load and read the latest props here.
  const latest = useRef({ onType, onActive, onBorrowed });
  useEffect(() => {
    latest.current = { onType, onActive, onBorrowed };
  });

  useEffect(() => {
    if (!frameDoc) return;
    const doc = frameDoc;
    const fields = new Map(page.fields.map((field) => [field.key, field]));
    const report = (key: string) => latest.current.onType(key, readField(doc, key));
    const editable = () => {
      for (const field of page.fields) {
        for (const element of fieldElements(doc, field.key)) {
          element.contentEditable = 'true';
          element.setAttribute('role', 'textbox');
          element.setAttribute('aria-label', field.label);
          element.setAttribute('aria-multiline', String(field.shape === 'text'));
        }
      }
    };
    editable();

    const hit = (event: Event) => {
      const element = fieldElementOf(event.target);
      const field = element && fields.get(element.dataset.pageField ?? '');
      return element && field ? { element, field } : null;
    };
    const onInput = (event: Event) => {
      const found = hit(event);
      if (found) report(found.field.key);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const found = hit(event);
      if (!found || event.isComposing) return;
      if (event.key === 'Enter' && found.field.shape === 'line') {
        event.preventDefault();
      } else if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        splitParagraph(found.element);
        report(found.field.key);
      } else if (event.key === 'Backspace' && joinToPrevious(found.element)) {
        event.preventDefault();
        report(found.field.key);
      }
    };
    const onPaste = (event: ClipboardEvent) => {
      const found = hit(event);
      if (!found) return;
      event.preventDefault();
      insertPlainText(doc, found.field, event.clipboardData?.getData('text/plain') ?? '');
      report(found.field.key);
    };
    const onFocusIn = (event: FocusEvent) => {
      const found = hit(event);
      if (found) latest.current.onActive(found.field.key);
    };
    const onFocusOut = (event: FocusEvent) => {
      const found = hit(event);
      // Moving between two paragraphs of one field is not leaving it.
      const next = fieldElementOf(event.relatedTarget);
      if (!found || next?.dataset.pageField === found.field.key) return;
      // Still the document's active element: the window lost focus, not the
      // field, and rewriting it would lose the caret someone comes back to.
      if (doc.activeElement === found.element) return;
      writeField(doc, found.field, shown(found.field, readField(doc, found.field.key)));
      editable();
    };
    // Nothing on the page works while it is being edited: a link would lose it.
    const onClick = (event: Event) => {
      event.preventDefault();
      if (hit(event)) return;
      const collection = borrowedFrom(event.target);
      if (collection) latest.current.onBorrowed(collection);
    };
    const refuse = (event: Event) => event.preventDefault();

    doc.addEventListener('input', onInput);
    doc.addEventListener('keydown', onKeyDown);
    doc.addEventListener('paste', onPaste);
    doc.addEventListener('focusin', onFocusIn);
    doc.addEventListener('focusout', onFocusOut);
    doc.addEventListener('click', onClick);
    doc.addEventListener('submit', refuse);
    doc.addEventListener('drop', refuse);
    return () => {
      doc.removeEventListener('input', onInput);
      doc.removeEventListener('keydown', onKeyDown);
      doc.removeEventListener('paste', onPaste);
      doc.removeEventListener('focusin', onFocusIn);
      doc.removeEventListener('focusout', onFocusOut);
      doc.removeEventListener('click', onClick);
      doc.removeEventListener('submit', refuse);
      doc.removeEventListener('drop', refuse);
    };
  }, [frameDoc, page]);

  const written = useRef(accepted);
  useEffect(() => {
    if (!frameDoc) return;
    const replaced = written.current !== accepted;
    written.current = accepted;
    const typingIn = replaced
      ? null
      : fieldElementOf(frameDoc.hasFocus() ? frameDoc.activeElement : null);
    for (const field of page.fields) {
      const elements = fieldElements(frameDoc, field.key);
      if (typingIn?.dataset.pageField !== field.key) {
        const wanted = shown(field, words[field.key]);
        if (elements.length > 0 && shown(field, readField(frameDoc, field.key)) !== wanted) {
          writeField(frameDoc, field, wanted);
        }
      }
      for (const element of fieldElements(frameDoc, field.key)) {
        element.contentEditable = 'true';
        element.toggleAttribute('data-over', over.has(field.key));
        element.toggleAttribute('data-active', active === field.key);
      }
    }
  }, [frameDoc, page, words, accepted, over, active]);

  // Follow the list: bring the field being edited there into view here.
  useEffect(() => {
    if (!frameDoc || active === null || frameDoc.hasFocus()) return;
    const [element] = fieldElements(frameDoc, active);
    if (element) scrollFrameTo(element);
  }, [frameDoc, active]);

  return (
    <PageFrame
      page={page}
      screen={screen}
      title={`${page.name}, with its words ready to edit`}
      frameRef={frameRef}
      onReady={onReady}
      className={className}
    />
  );
}
