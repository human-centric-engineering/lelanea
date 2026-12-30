/**
 * The page store against one set of rows (f-page-editor t-199): the first write
 * and what a read refuses.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';

import { createContentDbFake, type ContentDbFake } from '@/tests/helpers/app/content-db-fake';

const db = vi.hoisted(() => ({ current: null as ContentDbFake | null }));
vi.mock('@/lib/db/client', () => ({
  prisma: new Proxy({}, { get: (_target, key) => db.current?.client[key as string] }),
}));

import { ContentNotSeededError } from '@/lib/app/content/document-view';
import { getPageWords, parsePageWords, seedPageWords } from '@/lib/app/content/page-store';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const client = () => db.current!.client as unknown as PrismaClient;

beforeEach(() => {
  db.current = createContentDbFake();
});

describe('seedPageWords', () => {
  it('writes every page at revision 1, each with a whole first revision and no editor', async () => {
    const seed = buildPagesSeed();
    expect(await seedPageWords(seed, client())).toEqual({ status: 'seeded', pages: seed.length });

    const pages = db.current!.rows('appPage');
    const revisions = db.current!.rows('appPageRevision');
    expect(pages.map((row) => row.slug)).toEqual(seed.map((page) => page.id));
    for (const page of pages) {
      expect(revisions.filter((row) => row.pageId === page.id)).toEqual([
        expect.objectContaining({
          pageSlug: page.slug,
          revision: 1,
          words: page.words,
          changedFields: Object.keys(page.words as object),
          origin: 'seed',
          editorId: null,
        }),
      ]);
    }
  });

  it('writes nothing once any page is there, so a re-seed keeps an edit', async () => {
    await seedPageWords(buildPagesSeed(), client());
    const [page] = db.current!.rows('appPage');
    await client().appPage.update({
      where: { id: page.id as string },
      data: { words: { ...(page.words as object), headline: 'Edited.' }, revision: 2 },
    });
    const before = db.current!.fingerprint();

    expect((await seedPageWords(buildPagesSeed(), client())).status).toBe('skipped');
    expect(db.current!.fingerprint()).toBe(before);
  });
});

describe('getPageWords', () => {
  it('returns the row’s words', async () => {
    await seedPageWords(buildPagesSeed(), client());
    expect((await getPageWords('welcome_email')).button).toBe('Begin');
  });

  it('says the seed has not run when there is no row', async () => {
    await expect(getPageWords('home')).rejects.toThrow(ContentNotSeededError);
    await expect(getPageWords('home')).rejects.toThrow(/027-page-words/);
  });
});

describe('parsePageWords', () => {
  it('names the page and the field a row is missing', () => {
    expect(() => parsePageWords('waitlist_email', { message: 'x' })).toThrow(
      /"waitlist_email"[\s\S]*what_next/
    );
  });

  it('refuses a row for a page the app does not have', () => {
    expect(() => parsePageWords('retired_page', {})).toThrow(/no page "retired_page"/);
  });
});
