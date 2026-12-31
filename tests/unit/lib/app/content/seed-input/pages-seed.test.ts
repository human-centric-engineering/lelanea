/**
 * The page words as the seed builds them, and as the migration writes them
 * (f-page-editor t-199). Two routes to the same rows, pinned to each other here.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { APP_SCREENS, paragraphsOf } from '@/lib/app/content/page-definitions';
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
    expect(paragraphsOf(words('waitlist_email').message)).toEqual(passage('the_initiation', 7, 9));
  });

  it('refuses a page the app does not have, and a page left out', () => {
    const extra = copy();
    extra.pages.push({ id: 'pricing', words: {} });
    expect(() => buildPagesSeed(extra)).toThrow(/pricing/);

    const short = copy();
    short.pages.pop();
    expect(() => buildPagesSeed(short)).toThrow(/no words for "app_resources"/);
  });

  it('refuses words that do not fit', () => {
    const long = copy();
    long.pages[0].words.headline = 'x'.repeat(500);
    expect(() => buildPagesSeed(long)).toThrow(/"home".*"Headline" is \d+ characters longer/);
  });
});

const migration = (name: string) =>
  readFileSync(path.join(process.cwd(), 'prisma/migrations', name, 'migration.sql'), 'utf8');

/** What a migration quotes between `$tag$` and `$tag$`. */
const quoted = (sql: string, tag: string) =>
  new RegExp(`\\$${tag}\\$([\\s\\S]*)\\$${tag}\\$`).exec(sql)?.[1] ?? '';

describe('the Heart page’s words', () => {
  it('say what Lelañea’s layout and the owner’s rulings say', () => {
    expect(words('heart')).toEqual({
      eyebrow: 'The Foundations',
      headline: 'The Heart Behind Lelanea',
      tagline: 'Every creation begins with an intention.',
      intro: 'Explore the philosophy, people, and wisdom that have shaped this experience.',
      intention_title: 'The Intention',
      intention_line: 'The understanding from which Lelanea emerged.',
      mission_title: 'The Mission',
      mission_line: 'What we aspire to cultivate.',
      guide_title: 'Meet Your Guide',
      guide_line: 'The experiences and work behind Lelanea.',
      lineage_title: 'The Lineage of Lelanea',
      lineage_line: 'The wisdom that informs our exploration.',
      disclaimer_link: 'Disclaimer',
      terms_link: 'Terms of use',
      button: 'Begin your self-exploration',
      resources_note: 'These readings are always available to you in Resources.',
      close_piece: 'Back',
    });
  });
});

const BYPASS = "set_config('app.bypass_rls', 'on', true)\n";

describe('the data migrations', () => {
  const sql = migration('20261230120100_app_page_words_data');
  const screensSql = migration('20261231110000_app_screen_words');
  const invitationSql = migration('20270101100000_app_invitation_words');
  const heartSql = migration('20270101110000_app_heart_words');
  const selfInquirySql = migration('20270101120000_app_self_inquiry_name');
  const greetingSql = migration('20261230140000_app_welcome_email_greeting');

  it('leave an existing database with exactly what the seed writes', () => {
    const embedded = JSON.parse(quoted(sql, 't199')) as {
      id: string;
      words: Record<string, string>;
    }[];
    const welcome = embedded.find((page) => page.id === 'welcome_email')!;
    // The second only moves a row that still says exactly this.
    expect(quoted(greetingSql, 'before')).toBe(welcome.words.greeting);
    welcome.words.greeting = quoted(greetingSql, 'after');

    const screens = JSON.parse(quoted(screensSql, 't202')) as typeof embedded;
    expect(screens.map((page) => page.id)).toEqual(APP_SCREENS.map((screen) => screen.id));

    const invitation = JSON.parse(quoted(invitationSql, 't205')) as typeof embedded;
    expect(invitation.map((page) => page.id)).toEqual(['invitation']);

    const heart = JSON.parse(quoted(heartSql, 't206')) as typeof embedded;
    expect(heart.map((page) => page.id)).toEqual(['heart']);

    const selfInquiry = JSON.parse(quoted(selfInquirySql, 't207')) as typeof embedded;
    expect(selfInquiry.map((page) => page.id)).toEqual(['self_inquiry']);

    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
    expect([...embedded, ...screens, ...invitation, ...heart, ...selfInquiry].sort(byId)).toEqual(
      buildPagesSeed().sort(byId)
    );
  });

  it.each([
    ['App screens', screensSql],
    ['the Invitation', invitationSql],
    ['the Heart page', heartSql],
    // From its page insert on: what comes before it renames, and has its own test.
    ['Self-Inquiry', `${BYPASS}${selfInquirySql.slice(selfInquirySql.indexOf('WITH "seed"'))}`],
  ])('add %s only where missing, and leave a fresh database to the seed', (_what, added) => {
    expect(added).toContain("set_config('app.bypass_rls', 'on', true)");
    // An org with no pages gets none: a row here would make the seed skip the rest.
    expect(added).toContain('SELECT DISTINCT "orgId" FROM "app_page"');
    expect(added).toMatch(
      /NOT EXISTS \(\s*SELECT 1 FROM "app_page" AS "p"\s*WHERE "p"."orgId" = "holder"."orgId" AND "p"."slug" = "seed"."slug"/
    );
    // Nothing that is there is changed or removed.
    expect(added.match(/^\s*(UPDATE|INSERT INTO|DELETE FROM|ALTER|DROP|TRUNCATE).*/gm)).toEqual([
      '  INSERT INTO "app_page" ("id", "slug", "words", "revision", "createdAt", "updatedAt", "orgId")',
      'INSERT INTO "app_page_revision" (',
    ]);
  });

  it('add the introduction last, and never name the tables Lelañea’s documents are in', () => {
    // It fills only an org that already has pages, so it must run after they are written.
    expect('20270101100000_app_invitation_words' > '20261231110000_app_screen_words').toBe(true);
    expect('20270101110000_app_heart_words' > '20270101100000_app_invitation_words').toBe(true);
    // The documents are Lelañea's. These name no table one is kept in.
    for (const added of [invitationSql, heartSql]) {
      expect(added.replace(/^--.*$/gm, '')).not.toMatch(/app_foundational_document|app_document/);
    }
  });

  it('greet people in the rewritten welcome statement, leaving an edited row alone', () => {
    const greeting = paragraphsOf(words('welcome_email').greeting);
    expect(greeting[0]).toBe('Welcome, {{first_name}}.');
    expect(greeting.at(-1)).toBe('Welcome to a deeper exploration of Self.');

    expect(greetingSql).toContain('"p"."revision" = 1');
    expect(greetingSql).toContain(`"p"."words"->>'greeting' = "greeting"."before"`);
    expect(greetingSql).toContain("set_config('app.bypass_rls', 'on', true)");
    // One row of one table changes, and a history row records it.
    expect(greetingSql.match(/^\s*(UPDATE|INSERT INTO|DELETE FROM|ALTER|DROP).*/gm)).toEqual([
      '  UPDATE "app_page" AS "p"',
      'INSERT INTO "app_page_revision" (',
    ]);
  });

  it('writes only where the documents are and the pages are not, and names each org', () => {
    expect(sql).toContain('SELECT DISTINCT "orgId" FROM "app_document_collection"');
    expect(sql).toContain('WHERE NOT EXISTS (SELECT 1 FROM "app_page"');
    expect(sql).toContain("set_config('app.bypass_rls', 'on', true)");
  });
});
