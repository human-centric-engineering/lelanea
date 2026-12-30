/**
 * The page words as the seed builds them, and as the migration writes them
 * (f-page-editor t-199). Two routes to the same rows, pinned to each other here.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { paragraphsOf } from '@/lib/app/content/page-definitions';
import { buildFoundationalSeed } from '@/lib/app/content/seed-input/foundational-seed';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';
import raw from '@/seed-data/drafted/lelanea_page_words.json';

const copy = () =>
  structuredClone(raw) as unknown as {
    provenance: unknown;
    pages: { id: string; words: Record<string, string> }[];
  };
const words = (id: string) => buildPagesSeed().find((page) => page.id === id)!.words;

/** One stretch of a document's paragraphs, as her file has them. */
function passage(documentId: string, from: number, to: number): string[] {
  const document = buildFoundationalSeed().documents.find((entry) => entry.id === documentId)!;
  return document.blocks
    .slice(from, to + 1)
    .map((block) => (block.type === 'list' ? '' : block.text));
}

describe('buildPagesSeed', () => {
  it('returns the pages the words first came from her documents to', () => {
    // The home page cards go back to their original short text (owner ruling,
    // 30 December 2026). A slip in copying one would be a change to her words.
    const home = words('home');
    expect([home.headline]).toEqual(passage('the_heart_behind_lelanea', 0, 0));
    expect([home.intro]).toEqual(passage('the_heart_behind_lelanea', 1, 1));
    expect(home.quote).toBe(passage('the_heart_behind_lelanea', 7, 8).join(' '));
    expect(paragraphsOf(home.card1_body)).toEqual(passage('the_initiation', 7, 9));
    expect(paragraphsOf(home.card2_body)).toEqual(passage('the_initiation', 51, 59));
    expect(paragraphsOf(home.card3_body)).toEqual(passage('disclaimer', 65, 66));
    expect(paragraphsOf(words('welcome_email').greeting)).toEqual(passage('the_initiation', 0, 6));
    expect(paragraphsOf(words('waitlist_email').message)).toEqual(passage('the_initiation', 7, 9));
  });

  it('refuses a page the app does not have, and a page left out', () => {
    const extra = copy();
    extra.pages.push({ id: 'pricing', words: {} });
    expect(() => buildPagesSeed(extra)).toThrow(/pricing/);

    const short = copy();
    short.pages.pop();
    expect(() => buildPagesSeed(short)).toThrow(/no words for "waitlist_email"/);
  });

  it('refuses words that do not fit', () => {
    const long = copy();
    long.pages[0].words.headline = 'x'.repeat(500);
    expect(() => buildPagesSeed(long)).toThrow(/"home".*"Headline" is \d+ characters longer/);
  });
});

describe('the data migration', () => {
  const sql = readFileSync(
    path.join(process.cwd(), 'prisma/migrations/20261230120100_app_page_words_data/migration.sql'),
    'utf8'
  );

  it('embeds exactly what the seed writes', () => {
    const embedded = /\$t199\$([\s\S]*)\$t199\$/.exec(sql)?.[1];
    expect(JSON.parse(embedded ?? 'null')).toEqual(buildPagesSeed());
  });

  it('writes only where the documents are and the pages are not, and names each org', () => {
    expect(sql).toContain('SELECT DISTINCT "orgId" FROM "app_document_collection"');
    expect(sql).toContain('WHERE NOT EXISTS (SELECT 1 FROM "app_page"');
    expect(sql).toContain("set_config('app.bypass_rls', 'on', true)");
  });
});
