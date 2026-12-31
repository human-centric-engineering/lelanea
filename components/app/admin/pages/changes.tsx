/** What changed in a page's words, field by field (f-page-editor t-200). */

import { WordChanges } from '@/components/app/admin/drafts/word-changes';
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
            <WordChanges before={from[field.key]} after={to[field.key]} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
