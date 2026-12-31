/** One text against another, what went struck through and what came underlined. */

import { diffWords } from '@/components/app/admin/drafts/word-diff';

export function WordChanges({ before, after }: { before: string; after: string }) {
  return diffWords(before, after).map((part, index) =>
    part.kind === 'same' ? (
      <span key={index}>{part.text}</span>
    ) : part.kind === 'added' ? (
      <ins
        key={index}
        className="bg-emerald-100 text-emerald-950 decoration-emerald-700 dark:bg-emerald-900 dark:text-emerald-50"
      >
        {part.text}
      </ins>
    ) : (
      <del
        key={index}
        className="bg-rose-100 text-rose-950 decoration-rose-700 dark:bg-rose-950 dark:text-rose-100"
      >
        {part.text}
      </del>
    )
  );
}
