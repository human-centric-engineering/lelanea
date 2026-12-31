/**
 * A document's words as the editor holds them (f-page-editor t-201): what a
 * draft keeps, how what was typed is tidied, and why it cannot be published.
 * Client-safe and pure, so the screen and the server agree.
 */

import { z } from 'zod';

import { stableJson } from '@/lib/app/content/admin/keyed-import';
import { brokenSections } from '@/lib/app/content/admin/readers';
import { documentEditSchema } from '@/lib/app/content/admin/validation';
import type { FoundationalDocumentDetail } from '@/lib/app/content/document-view';
import { blockTexts, mayStayAsStored, tidyBlocks } from '@/lib/app/content/document-words';
import { withMergeFields } from '@/lib/app/content/page-words';
import { storedDocumentBlockSchema, type StoredDocumentBlock } from '@/lib/app/content/schemas';

const text = (max: number) => z.string().max(max);

/**
 * What a draft may hold. Looser than what may be published: refusing to keep a
 * half-written document would lose words. The limits only bound the row.
 */
export const documentWordsSchema = z.strictObject({
  title: text(2_000),
  /** Empty for none, as are the layout and the note. */
  subtitle: text(2_000),
  category: documentEditSchema.shape.category,
  surface: text(500),
  renderStyle: text(500),
  renderNote: text(5_000),
  /**
   * Empty for "the next one, or no change". Only a label somebody typed is
   * kept: a draft holding the version of its day would put it back when it was
   * published after another change.
   */
  version: text(200),
  blocks: z.array(storedDocumentBlockSchema).min(1).max(2_000),
});
export type DocumentWords = z.infer<typeof documentWordsSchema>;

/** A document as published, for the editor to compare with. */
export function publishedDocumentWords(
  document: Pick<
    FoundationalDocumentDetail,
    'title' | 'subtitle' | 'category' | 'surface' | 'renderStyle' | 'renderNote' | 'blocks'
  >
): DocumentWords {
  return {
    title: document.title,
    subtitle: document.subtitle ?? '',
    category: document.category,
    surface: document.surface,
    renderStyle: document.renderStyle ?? '',
    renderNote: document.renderNote ?? '',
    version: '',
    blocks: [...document.blocks],
  };
}

const LINES = ['title', 'subtitle', 'surface', 'renderStyle', 'renderNote', 'version'] as const;

const tidyLine = (value: string) => withMergeFields(value).replace(/\s+/g, ' ').trim();

/** What a draft is compared with. */
export interface PublishedDocument {
  published: DocumentWords;
  /** The published version label. */
  version: string;
}

/**
 * Typed words as they are kept. A part that only differs from what is published
 * by the tidying keeps the published form, so opening a document, or changing
 * its settings, never rewrites words nobody touched. The published version
 * label, typed again, asks for nothing.
 */
export function tidyDocumentWords(
  words: DocumentWords,
  { published, version }: PublishedDocument
): DocumentWords {
  const next = { ...words };
  for (const key of LINES) {
    const tidied = tidyLine(words[key]);
    next[key] = tidied === tidyLine(published[key]) ? published[key] : tidied;
  }
  if (next.version === version) next.version = '';
  next.blocks = blocksToKeep(words.blocks, published.blocks);
  return next;
}

/** Typed blocks as they are stored: tidied, or as published if nobody changed them. */
export function blocksToKeep(
  typed: readonly StoredDocumentBlock[],
  published: StoredDocumentBlock[]
): StoredDocumentBlock[] {
  const tidied = tidyBlocks(typed);
  return mayStayAsStored(published) && stableJson(tidied) === stableJson(tidyBlocks(published))
    ? published
    : tidied;
}

/** The parts that differ, by key. Neither side is tidied here. */
export function changedDocumentParts(
  before: DocumentWords,
  after: DocumentWords
): (keyof DocumentWords)[] {
  return documentWordsSchema
    .keyof()
    .options.filter((key) => stableJson(before[key]) !== stableJson(after[key]));
}

const AGREED_PARTS: readonly (keyof DocumentWords)[] = ['title', 'subtitle', 'blocks', 'version'];

/** Whether publishing these would ask everyone to agree again. The server decides too. */
export function asksAgain(
  document: { requiresAcknowledgement: boolean; published: DocumentWords },
  words: DocumentWords
): boolean {
  return (
    document.requiresAcknowledgement &&
    changedDocumentParts(document.published, words).some((part) => AGREED_PARTS.includes(part))
  );
}

/** Why these words cannot be published, one sentence each, or none. */
export function documentProblems(id: string, words: DocumentWords): string[] {
  const problems: string[] = [];
  const parsed = documentEditSchema.safeParse({
    ...words,
    // Empty means the version is left to the save.
    version: words.version === '' ? '1' : words.version,
  });
  if (!parsed.success) problems.push(...parsed.error.issues.map((issue) => issue.message));

  const written = blockTexts(words.blocks);
  if (written.every((value) => value.trim() === '')) problems.push('The document has no words.');
  else if (words.blocks.some((block) => block.type === 'heading' && block.text.trim() === '')) {
    problems.push('A heading has no words. Write some, or remove it.');
  }
  if ([words.title, words.subtitle].some((value) => value.includes('{{'))) {
    problems.push('The title and subtitle cannot use a value that is filled in for each reader.');
  }
  // Pages print both as plain text, in tabs and links too.
  if ([words.title, words.subtitle].some((value) => value.includes('**'))) {
    problems.push('The title and subtitle cannot have bold in them. Take out the **.');
  }
  // Only the exact field is filled in, so `{{firstName}}` would be shown as typed.
  if (written.some((value) => value.replaceAll('{{first_name}}', '').includes('{{'))) {
    problems.push(
      'The words have a value in {{ }} that nothing fills in. Only [First Name] is filled in.'
    );
  }
  const broken = brokenSections(id, words.blocks);
  if (broken !== null) problems.push(broken);
  return [...new Set(problems)];
}
