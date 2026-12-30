/** What changed between two texts, word by word (f-page-editor t-200). Pure. */

export interface DiffPart {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

/**
 * The longest run of words the two share stays; the rest is removed or added.
 * Spaces and line breaks are kept as parts of their own, so the text reads as
 * written. A page's longest field is a few hundred words, well within the
 * table this builds.
 */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.split(/(\s+)/).filter((part) => part !== '');
  const b = after.split(/(\s+)/).filter((part) => part !== '');
  const shared = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      shared[i][j] =
        a[i] === b[j] ? shared[i + 1][j + 1] + 1 : Math.max(shared[i + 1][j], shared[i][j + 1]);
    }
  }

  const parts: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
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
  return byPhrase(parts);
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
