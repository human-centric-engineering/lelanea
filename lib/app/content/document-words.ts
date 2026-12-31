/**
 * The words inside a document's blocks (f-page-editor t-201): where paragraphs
 * start, and which values are still to be filled in. Client-safe and pure.
 */

import { paragraphsOf } from '@/lib/app/content/page-definitions';
import { withMergeFields } from '@/lib/app/content/page-words';
import { findPlaceholders } from '@/lib/app/content/placeholders';
import type { StoredDocumentBlock } from '@/lib/app/content/schemas';

type Block = StoredDocumentBlock;

const BLANK_LINE = /\n[^\S\n]*\n/;

/** Text as its paragraphs. Text with no blank line comes back exactly as it was. */
function pieces(text: string): string[] {
  if (!BLANK_LINE.test(text)) return [text];
  const paragraphs = paragraphsOf(text);
  return paragraphs.length === 0 ? [''] : paragraphs;
}

/**
 * Blocks with a blank line inside one starting a new block, in the same
 * section. HTML shows a line break as a space, so blank lines typed or pasted
 * into one block used to vanish on the page (December 2026).
 *
 * After a heading the rest is body text, as pressing Enter in one makes it. A
 * list item becomes more items.
 *
 * Every read applies this (`toDocumentDetail`), so words stored before now are
 * shown right without being rewritten. Every save applies it too (`tidyBlocks`).
 */
export function withParagraphs(blocks: readonly Block[]): Block[] {
  return blocks.flatMap((block): Block[] => {
    if (block.type === 'list') return [{ ...block, items: block.items.flatMap(pieces) }];
    const [first, ...rest] = pieces(block.text);
    return [
      { ...block, text: first },
      ...rest.map((text): Block => ({ type: 'paragraph', text, section: block.section })),
    ];
  });
}

function withTexts(block: Block, change: (text: string) => string): Block {
  return block.type === 'list'
    ? { ...block, items: block.items.map(change) }
    : { ...block, text: change(block.text) };
}

/** `[First Name]` typed as text, as the merge field that is filled in. */
export function withBlockMergeFields(blocks: readonly Block[]): Block[] {
  return blocks.map((block) => withTexts(block, withMergeFields));
}

/** The merge field as an admin reads and types it. `tidyBlocks` turns it back. */
export function typedBlocks(blocks: readonly Block[]): Block[] {
  return blocks.map((block) =>
    withTexts(block, (text) => text.replaceAll('{{first_name}}', '[First Name]'))
  );
}

/**
 * Typed blocks as they are stored: blank lines start paragraphs, `[First Name]`
 * is the merge field, and paragraphs and list items with nothing in them go.
 * An empty heading stays, for whoever publishes to be told about.
 */
export function tidyBlocks(blocks: readonly Block[]): Block[] {
  const unified = blocks.map((block) =>
    withTexts(block, (text) => withMergeFields(text.replace(/\r\n?/g, '\n')))
  );
  const kept = withParagraphs(unified).flatMap((block): Block[] => {
    if (block.type === 'heading') return [block];
    if (block.type === 'paragraph') return block.text.trim() === '' ? [] : [block];
    const items = block.items.filter((item) => item.trim() !== '');
    return items.length === 0 ? [] : [{ ...block, items }];
  });
  // A document always has a block, even one with nothing in it yet.
  return kept.length > 0
    ? kept
    : [{ type: 'paragraph', text: '', section: blocks[0]?.section ?? null }];
}

/**
 * Whether stored words may be left as they are when tidying is all that would
 * change them. A blank line may: every read splits it. The reader's name typed
 * as text may not, because nothing fills it in until it is stored as the field.
 */
export function mayStayAsStored(blocks: readonly Block[]): boolean {
  return blockTexts(blocks).every((text) => withMergeFields(text) === text);
}

/** The text of every block and list item, in order. */
export function blockTexts(blocks: readonly Block[]): string[] {
  return blocks.flatMap((block) => (block.type === 'list' ? block.items : [block.text]));
}

/**
 * The values the words leave to be filled in, in order. Worked out, never
 * typed: a list typed with commas split `[Month Day, Year]` in two.
 */
export function documentPlaceholders(blocks: readonly Block[]): string[] {
  return [...new Set(blockTexts(blocks).flatMap(findPlaceholders))];
}
