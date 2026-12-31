/** What changed in a page's words, field by field (f-page-editor t-200). */

import { diffWords } from '@/components/app/admin/pages/word-diff';
import type { PageDefinition } from '@/lib/app/content/page-definitions';
import { typedWords, type StoredWords } from '@/lib/app/content/page-words';

export function changedFields(page: PageDefinition, before: StoredWords, after: StoredWords) {
  return page.fields.filter((field) => before[field.key] !== after[field.key]);
}

export function Changes({
  page,
  before,
  after,
}: {
  page: PageDefinition;
  before: StoredWords;
  after: StoredWords;
}) {
  const from = typedWords(before);
  const to = typedWords(after);
  return (
    <dl className="space-y-4">
      {changedFields(page, before, after).map((field) => (
        <div key={field.key}>
          <dt className="text-sm font-medium">{field.label}</dt>
          <dd className="mt-1 rounded-md border p-3 text-sm leading-relaxed whitespace-pre-wrap">
            {diffWords(from[field.key], to[field.key]).map((part, index) =>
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
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
