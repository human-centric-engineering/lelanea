/**
 * The pages file, out and back in (f-page-editor t-199): the REAL export,
 * planner and write against one set of seeded rows.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';

import { createContentDbFake, type ContentDbFake } from '@/tests/helpers/app/content-db-fake';

const db = vi.hoisted(() => ({ current: null as ContentDbFake | null }));
vi.mock('@/lib/db/client', () => ({
  prisma: new Proxy({}, { get: (_target, key) => db.current?.client[key as string] }),
}));

import { ValidationError } from '@/lib/api/errors';
import {
  exportPagesFile,
  parsePagesFile,
  writePagesImport,
  type PagesFile,
} from '@/lib/app/content/admin/pages';
import type { Tx } from '@/lib/app/content/admin/shared';
import { PAGE_DEFINITIONS } from '@/lib/app/content/page-definitions';
import { seedPageWords } from '@/lib/app/content/page-store';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const write = (file: PagesFile, removeAbsent = false) =>
  writePagesImport(db.current!.client as unknown as Tx, file, removeAbsent, 'admin-1');
const row = (slug: string) => db.current!.rows('appPage').find((page) => page.slug === slug)!;

beforeEach(async () => {
  db.current = createContentDbFake();
  await seedPageWords(buildPagesSeed(), db.current.client as unknown as PrismaClient);
});

describe('exportPagesFile', () => {
  it('writes pages and fields in the code’s order, and parses back unchanged', async () => {
    const file = await exportPagesFile();

    expect(file.pages.map((page) => [page.id, Object.keys(page.words)])).toEqual(
      PAGE_DEFINITIONS.map((page) => [page.id, page.fields.map((field) => field.key)])
    );
    const plan = await write(parsePagesFile(JSON.parse(JSON.stringify(file))));
    expect(plan).toMatchObject({ refusals: [], writesNothing: true });
  });

  it('says there is nothing to export before the seed', async () => {
    db.current = createContentDbFake();
    await expect(exportPagesFile()).rejects.toMatchObject({
      details: { reason: 'nothing_to_export' },
    });
  });
});

describe('writePagesImport', () => {
  it('updates only what changed, and records who and which fields', async () => {
    const file = await exportPagesFile();
    file.pages[0].words.headline = 'Imported headline.';

    const plan = await write(file);

    expect(plan.sections[0].updates).toEqual([{ key: 'home', changedFields: ['headline'] }]);
    expect(row('home')).toMatchObject({ revision: 2 });
    expect((row('home').words as Record<string, string>).headline).toBe('Imported headline.');
    expect(
      db.current!.rows('appPageRevision').filter((revision) => revision.revision === 2)
    ).toEqual([
      expect.objectContaining({
        pageSlug: 'home',
        changedFields: ['headline'],
        origin: 'admin',
        editorId: 'admin-1',
      }),
    ]);
  });

  it('stores the words tidied, so a typed [First Name] is filled in', async () => {
    const file = await exportPagesFile();
    const welcome = file.pages.find((page) => page.id === 'welcome_email')!;
    welcome.words.greeting = 'Welcome, [First Name].\r\n\r\n\r\nHello.';
    welcome.words.button = '**Begin**';

    // The button tidies back to what is stored, so it is not a change.
    expect((await write(file)).sections[0].updates).toEqual([
      { key: 'welcome_email', changedFields: ['greeting'] },
    ]);
    expect(row('welcome_email').words).toMatchObject({
      greeting: 'Welcome, {{first_name}}.\n\nHello.',
      button: 'Begin',
    });
  });

  it('takes an App screen’s words like a page’s', async () => {
    const file = await exportPagesFile();
    file.pages.find((page) => page.id === 'app_welcome')!.words.headline = 'Imported.';

    expect((await write(file)).sections[0].updates).toEqual([
      { key: 'app_welcome', changedFields: ['headline'] },
    ]);
    expect(row('app_welcome')).toMatchObject({ revision: 2, words: { headline: 'Imported.' } });
  });

  it('keeps a page the file leaves out, and refuses to remove one', async () => {
    const file = await exportPagesFile();
    file.pages = file.pages.slice(0, 1);

    expect((await write(file)).sections[0].kept).toEqual(
      PAGE_DEFINITIONS.map((page) => page.id).filter((id) => id !== 'home')
    );
    expect((await write(file, true)).refusals).toEqual([
      expect.stringContaining('Pages cannot be removed'),
    ]);
  });

  it('refuses words that do not fit, and writes none of the file', async () => {
    const file = await exportPagesFile();
    file.pages[0].words.headline = 'x'.repeat(200);
    file.pages[1].words.headline = 'A good change.';
    const before = db.current!.fingerprint();

    expect((await write(file)).refusals).toEqual([
      expect.stringMatching(/^Home: "Headline" is \d+ characters longer/),
    ]);
    expect(db.current!.fingerprint()).toBe(before);
  });

  it('refuses a page with no row here', async () => {
    const file = await exportPagesFile();
    db.current = createContentDbFake();
    expect((await write(file)).refusals).toHaveLength(PAGE_DEFINITIONS.length);
  });
});

describe('parsePagesFile', () => {
  it('names an unknown page, a repeated page and a wrong field', () => {
    const [home] = buildPagesSeed();
    const errorsOf = (raw: unknown) => {
      try {
        parsePagesFile(raw);
        return null;
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        return JSON.stringify((error as ValidationError).details);
      }
    };
    expect(errorsOf({ pages: [{ id: 'pricing', words: {} }] })).toContain('no page \\"pricing\\"');
    expect(errorsOf({ pages: [home, home] })).toContain('in the file twice');
    expect(errorsOf({ pages: [{ id: 'home', words: { ...home.words, extra: 'x' } }] })).toContain(
      'extra'
    );
  });
});
