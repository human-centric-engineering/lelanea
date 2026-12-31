/**
 * What changed between two versions of a document's blocks (f-page-editor
 * t-201). Pure.
 *
 * Paragraphs that are the same are matched first, and only what lies between
 * them is compared word by word. So a long document with a small change shows
 * that change, and one paragraph made two reads as the words it always was with
 * a break in them.
 */

import { longestShared, sharedEnds } from '@/components/app/admin/drafts/word-diff';
import { typedBlocks } from '@/lib/app/content/document-words';
import type { StoredDocumentBlock } from '@/lib/app/content/schemas';

export type DocumentDiffPart =
  | { kind: 'same'; text: string }
  /** Unchanged paragraphs left out between two changes. */
  | { kind: 'gap' }
  | { kind: 'changed'; before: string; after: string };

/** A document as lines of text: a paragraph, a heading or a list item each, as typed. */
export function linesOf(blocks: readonly StoredDocumentBlock[]): string[] {
  return typedBlocks(blocks).flatMap((block) => {
    if (block.type === 'list') return block.items.map((item) => `• ${item}`);
    if (block.type === 'paragraph') return [block.text];
    const number = block.number === undefined ? '' : ` (number ${block.number})`;
    return [`Heading level ${block.level}${number}: ${block.text}`];
  });
}

export function diffBlocks(
  before: readonly StoredDocumentBlock[],
  after: readonly StoredDocumentBlock[]
): DocumentDiffPart[] {
  const allBefore = linesOf(before);
  const allAfter = linesOf(after);
  const { start, end } = sharedEnds(allBefore, allAfter);
  const a = allBefore.slice(start, allBefore.length - end);
  const b = allAfter.slice(start, allAfter.length - end);
  const shared = longestShared(a, b);

  const parts: DocumentDiffPart[] = [];
  const same = (lines: readonly string[]) =>
    parts.push(...lines.map((text) => ({ kind: 'same', text }) as const));
  let removed: string[] = [];
  let added: string[] = [];
  const flush = () => {
    if (removed.length + added.length > 0) {
      parts.push({ kind: 'changed', before: removed.join('\n\n'), after: added.join('\n\n') });
    }
    removed = [];
    added = [];
  };

  same(allBefore.slice(0, start));
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      same([a[i]]);
      i += 1;
      j += 1;
    } else if (i < a.length && (j === b.length || shared[i + 1][j] >= shared[i][j + 1])) {
      removed.push(a[i]);
      i += 1;
    } else {
      added.push(b[j]);
      j += 1;
    }
  }
  flush();
  same(allBefore.slice(allBefore.length - end));
  return aroundChanges(parts);
}

/** Each change with the unchanged paragraph either side of it, and the rest left out. */
function aroundChanges(parts: readonly DocumentDiffPart[]): DocumentDiffPart[] {
  const near = parts.map((part, index) =>
    [parts[index - 1], part, parts[index + 1]].some((one) => one?.kind === 'changed')
  );
  return parts.flatMap((part, index): DocumentDiffPart[] => {
    if (near[index]) return [part];
    return index === 0 || near[index - 1] ? [{ kind: 'gap' }] : [];
  });
}

/** The sections in order, for when their names changed and the words did not. */
export function sectionNames(blocks: readonly StoredDocumentBlock[]): string {
  return blocks
    .filter((block, index) => index === 0 || block.section !== blocks[index - 1].section)
    .map((block) => block.section ?? 'no section')
    .join('\n');
}
