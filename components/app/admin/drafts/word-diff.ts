/** What changed between two texts, word by word (f-page-editor t-200). Pure. */

export interface DiffPart {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

/** Two texts too long to compare word by word, as the size of the table that would take. */
const MAX_TABLE = 4_000_000;

/**
 * The longest run of words the two share stays; the rest is removed or added.
 * Spaces and line breaks are kept as parts of their own, so the text reads as
 * written. What the two start and end with is matched first, so a long text
 * with a small change is compared only where it changed.
 */
export function diffWords(before: string, after: string): DiffPart[] {
  const allBefore = before.split(/(\s+)/).filter((part) => part !== '');
  const allAfter = after.split(/(\s+)/).filter((part) => part !== '');
  const { start, end } = sharedEnds(allBefore, allAfter);
  const a = allBefore.slice(start, allBefore.length - end);
  const b = allAfter.slice(start, allAfter.length - end);

  const parts: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
  if (start > 0) push('same', allBefore.slice(0, start).join(''));
  if ((a.length + 1) * (b.length + 1) > MAX_TABLE) {
    push('removed', a.join(''));
    push('added', b.join(''));
    if (end > 0) push('same', allBefore.slice(-end).join(''));
    return parts;
  }

  const shared = longestShared(a, b);
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push('same', a[i]);
      i += 1;
      j += 1;
    } else if (i < a.length && (j === b.length || shared[i + 1][j] >= shared[i][j + 1])) {
      push('removed', a[i]);
      i += 1;
    } else {
      push('added', b[j]);
      j += 1;
    }
  }
  if (end > 0) push('same', allBefore.slice(-end).join(''));
  return byPhrase(parts);
}

/** How many parts two lists have in common at the start and, past those, at the end. */
export function sharedEnds(
  a: readonly string[],
  b: readonly string[]
): { start: number; end: number } {
  const most = Math.min(a.length, b.length);
  let start = 0;
  while (start < most && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < most - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  return { start, end };
}

/** `[i][j]`: the length of the longest run shared by `a` from `i` and `b` from `j`. */
export function longestShared(a: readonly string[], b: readonly string[]): Uint16Array[] {
  const shared = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      shared[i][j] =
        a[i] === b[j] ? shared[i + 1][j + 1] + 1 : Math.max(shared[i + 1][j], shared[i][j + 1]);
    }
  }
  return shared;
}

/**
 * One removal then one addition for each stretch that changed. Two rewritten
 * phrases share their spaces, and marking each word between them apart reads
 * as noise, so a space between two changes belongs to both.
 */
function byPhrase(parts: readonly DiffPart[]): DiffPart[] {
  const phrases: DiffPart[] = [];
  let removed = '';
  let added = '';
  const flush = () => {
    if (removed !== '') phrases.push({ kind: 'removed', text: removed });
    if (added !== '') phrases.push({ kind: 'added', text: added });
    removed = '';
    added = '';
  };
  parts.forEach((part, index) => {
    if (part.kind === 'removed') {
      removed += part.text;
    } else if (part.kind === 'added') {
      added += part.text;
    } else if (part.text.trim() === '' && index > 0 && index < parts.length - 1) {
      removed += part.text;
      added += part.text;
    } else {
      flush();
      phrases.push(part);
    }
  });
  flush();
  return phrases;
}
