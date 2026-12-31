/**
 * The words each page and email owns, read and first written (f-page-editor
 * t-199). `page-definitions.ts` says which pages and which words.
 *
 * Read per request with no cache, like the documents: an edit is what the next
 * visitor sees. Validated on the way out, so a row missing a field throws
 * naming it instead of rendering a hole.
 *
 * @see lib/app/content/admin/pages.ts — every write after the first
 */

import type { TenancyClient } from '@/lib/db/tenancy-extension';
import { prisma as defaultClient } from '@/lib/db/client';
import { ContentNotSeededError } from '@/lib/app/content/document-view';
import {
  APP_SCREENS,
  pageDefinition,
  type AppScreenId,
  type PageId,
  type PageWords,
} from '@/lib/app/content/page-definitions';
import { pageWordsSchema, type StoredWords } from '@/lib/app/content/page-words';
import { idsBySlug } from '@/lib/app/content/row-ids';

/** What the seed writes for one page. */
export interface PageSeed {
  id: PageId;
  words: StoredWords;
}

/**
 * A stored row's words, checked against its page's fields.
 *
 * @throws naming the page and the field that is missing or left over.
 */
export function parsePageWords(slug: string, stored: unknown): StoredWords {
  const page = pageDefinition(slug);
  if (!page) throw new Error(`There is no page "${slug}" in PAGE_DEFINITIONS.`);
  const parsed = pageWordsSchema(page).safeParse(stored);
  if (!parsed.success) {
    throw new Error(
      `The words of page "${slug}" failed validation on read: ${parsed.error.message}. ` +
        'A field added to PAGE_DEFINITIONS needs a migration that adds it to stored rows.'
    );
  }
  return parsed.data;
}

/**
 * One page's words as published.
 *
 * @throws ContentNotSeededError when the page has no row.
 */
export async function getPageWords<Id extends PageId>(id: Id): Promise<PageWords<Id>> {
  const row = await defaultClient.appPage.findFirst({
    where: { slug: id },
    select: { words: true },
  });
  if (!row) throw new ContentNotSeededError(`Page "${id}" has no words`, '027-page-words.ts');
  // `parsePageWords` has checked that every one of this page's keys is there.
  return parsePageWords(id, row.words) as PageWords<Id>;
}

/** One App screen as the App is served it. */
export interface AppScreen {
  id: AppScreenId;
  /** Goes up each time the screen's words are published. */
  revision: number;
  words: StoredWords;
}

/**
 * Every App screen's published words, for `GET /api/v1/app/content/screens`.
 *
 * Built field by field from the definitions, so nothing else on the row (and no
 * website page or email) can reach the App by being there.
 *
 * @throws ContentNotSeededError when a screen has no row, naming it.
 */
export async function listAppScreens(): Promise<AppScreen[]> {
  const rows = await defaultClient.appPage.findMany({
    where: { slug: { in: APP_SCREENS.map((screen) => screen.id) } },
    select: { slug: true, words: true, revision: true },
  });
  return APP_SCREENS.map(({ id, fields }) => {
    const row = rows.find((candidate) => candidate.slug === id);
    if (!row) {
      throw new ContentNotSeededError(`App screen "${id}" has no words`, '027-page-words.ts');
    }
    const words = parsePageWords(id, row.words);
    return {
      id,
      revision: row.revision,
      words: Object.fromEntries(fields.map(({ key }) => [key, words[key]])),
    };
  });
}

export type SeedPagesResult = { status: 'seeded' | 'skipped'; pages: number };

/**
 * Write every page and its first revision, once (`fp4`): if any page row exists
 * this writes nothing, so a re-seed cannot undo an edit. No removal pass.
 */
export async function seedPageWords(
  seed: readonly PageSeed[],
  client: TenancyClient = defaultClient
): Promise<SeedPagesResult> {
  const existing = await client.appPage.findFirst({ select: { slug: true } });
  if (existing) return { status: 'skipped', pages: await client.appPage.count() };

  const now = new Date();
  const pages = seed.map(({ id, words }) => ({ slug: id, words: parsePageWords(id, words) }));
  await client.$transaction(async (tx) => {
    const pageId = idsBySlug(
      await tx.appPage.createManyAndReturn({
        data: pages.map((page) => ({ ...page, revision: 1, createdAt: now, updatedAt: now })),
        select: { id: true, slug: true },
      }),
      'page'
    );
    await tx.appPageRevision.createMany({
      data: pages.map(({ slug, words }) => ({
        pageSlug: slug,
        pageId: pageId(slug),
        revision: 1,
        words,
        changedFields: Object.keys(words),
        origin: 'seed' as const,
        editorId: null,
        changedAt: now,
      })),
    });
  });
  return { status: 'seeded', pages: pages.length };
}
