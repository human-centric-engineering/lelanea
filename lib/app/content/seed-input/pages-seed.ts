/**
 * The first words of every page and email, as seed material (f-page-editor
 * t-199). Seeds and tests only: a request reads `app_page` through
 * `@/lib/app/content/page-store`.
 *
 * Throws if the file and `PAGE_DEFINITIONS` disagree about which pages or
 * fields there are, or if any words do not fit their place.
 */

import { z } from 'zod';

import rawPageWords from '@/seed-data/drafted/lelanea_page_words.json';
import { PAGE_DEFINITIONS } from '@/lib/app/content/page-definitions';
import { pageWordsSchema, wordProblems } from '@/lib/app/content/page-words';
import type { PageSeed } from '@/lib/app/content/page-store';

const fileSchema = z.strictObject({
  provenance: z.strictObject({ status: z.string(), note: z.string() }),
  pages: z.array(z.strictObject({ id: z.string(), words: z.unknown() })),
});

export function buildPagesSeed(raw: unknown = rawPageWords): PageSeed[] {
  const file = fileSchema.parse(raw);
  const known: readonly string[] = PAGE_DEFINITIONS.map((page) => page.id);
  const extra = file.pages.filter((page) => !known.includes(page.id));
  if (extra.length > 0) {
    throw new Error(
      `lelanea_page_words.json has pages the app does not: ${extra.map((page) => page.id).join(', ')}`
    );
  }
  return PAGE_DEFINITIONS.map((page) => {
    const entry = file.pages.find((candidate) => candidate.id === page.id);
    if (!entry) throw new Error(`lelanea_page_words.json has no words for "${page.id}"`);
    const words = pageWordsSchema(page).parse(entry.words);
    const problems = wordProblems(page, words);
    if (problems.length > 0) throw new Error(`Page "${page.id}": ${problems.join(' ')}`);
    return { id: page.id, words };
  });
}
