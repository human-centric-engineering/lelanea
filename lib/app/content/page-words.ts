/**
 * What a page's stored words must be (f-page-editor t-199): the schema every
 * read, save and import of `app_page.words` goes through. Client-safe.
 */

import { z } from 'zod';

import type { PageDefinition, PageField } from '@/lib/app/content/page-definitions';

/** One page's words by field key, for code that serves any page. */
export type StoredWords = Record<string, string>;

/** Comfortably past any field's room, so a draft may overflow and be told so. */
export const MAX_FIELD_LENGTH = 5_000;

/**
 * Tidy what was typed, without changing what it says.
 *
 * - Line endings become `\n`, and three or more collapse to one blank line.
 * - A `line` field is one line: a break in one becomes a space.
 * - `[First Name]`, typed the way the documents write a value still to be
 *   filled in, becomes `{{first_name}}`, which is what gets filled in. Typed as
 *   text it used to reach the reader as text (December 2026).
 * - Bold markers go from a `plain` field, which would show them as asterisks.
 */
export function tidyWords(field: Pick<PageField, 'shape' | 'plain'>, raw: string): string {
  const typed = field.plain ? raw.replaceAll('**', '') : raw;
  const unified = withMergeFields(typed.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' '));
  return field.shape === 'line'
    ? unified.replace(/\s*\n\s*/g, ' ').trim()
    : unified
        .replace(/[^\S\n]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/** Every field of a page's words, tidied. What a save and an import both store. */
export function tidyPageWords(page: PageDefinition, words: StoredWords): StoredWords {
  return Object.fromEntries(
    page.fields.map((field) => [field.key, tidyWords(field, words[field.key] ?? '')])
  );
}

/** `[First Name]` in any casing, as the merge field that is filled in. */
export function withMergeFields(text: string): string {
  return text.replace(/\[\s*first[\s_]+name\s*\]/gi, '{{first_name}}');
}

/** The merge field as an admin reads and types it. `tidyWords` turns it back. */
export function typedText(value: string): string {
  return value.replaceAll('{{first_name}}', '[First Name]');
}

/** Every field of a page's words, as an admin reads and types them. */
export function typedWords(words: StoredWords): StoredWords {
  return Object.fromEntries(Object.entries(words).map(([key, value]) => [key, typedText(value)]));
}

/** Exactly this page's fields, each a string. A stored row must hold all of them. */
export function pageWordsSchema(page: PageDefinition): z.ZodType<StoredWords> {
  return z.strictObject(
    Object.fromEntries(page.fields.map((field) => [field.key, z.string().max(MAX_FIELD_LENGTH)]))
  );
}

/**
 * Why these words cannot be shown, one sentence per field, or none. Empty
 * leaves a hole in the layout; too long breaks it; a merge field nothing fills
 * reaches the reader as `{{first_name}}`.
 */
export function wordProblems(page: PageDefinition, words: StoredWords): string[] {
  return page.fields.flatMap((field) => {
    const value = words[field.key] ?? '';
    if (value.trim() === '') return [`"${field.label}" is empty.`];
    if (value.length > field.room) {
      return [
        `"${field.label}" is ${value.length - field.room} characters longer than its place on the page holds (${field.room}).`,
      ];
    }
    if (!field.firstName && value.includes('{{first_name}}')) {
      return [`"${field.label}" uses the reader’s name, which is not known there.`];
    }
    // Only the exact field is filled in, so `{{firstName}}` would be sent as typed.
    if (value.replaceAll('{{first_name}}', '').includes('{{')) {
      return [`"${field.label}" has a value in {{ }} that nothing fills in.`];
    }
    return [];
  });
}
