/**
 * GET /api/v1/app/content/screens (f-page-editor t-202), with the REAL page
 * store and the REAL editor services on one in-memory database: what the App is
 * served, and what an admin's draft does not change.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';
import type { PrismaClient } from '@prisma/client';

import { createContentDbFake, type ContentDbFake } from '@/tests/helpers/app/content-db-fake';

const db = vi.hoisted(() => ({ current: null as ContentDbFake | null }));
vi.mock('@/lib/db/client', () => ({
  prisma: new Proxy({}, { get: (_target, key) => db.current?.client[key as string] }),
}));

import { GET } from '@/app/api/v1/app/content/screens/route';
import {
  getPageForEditing,
  publishPageDraft,
  restorePageVersion,
  savePageDraft,
} from '@/lib/app/content/admin/page-editor';
import { APP_SCREENS } from '@/lib/app/content/page-definitions';
import { seedPageWords, type AppScreen } from '@/lib/app/content/page-store';
import { wordProblems } from '@/lib/app/content/page-words';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const client = () => db.current!.client as unknown as PrismaClient;
const EDITOR = { id: 'editor-7f3', email: 'editor@example.com' };
const SIGN_IN = { slug: 'app_sign_in' };
const URL_ = 'http://localhost/api/v1/app/content/screens';

async function ask(etag?: string, url = URL_) {
  const response = await GET(
    new Request(url, {
      headers: etag ? { 'if-none-match': etag } : {},
    }) as unknown as NextRequest
  );
  const text = await response.text();
  return {
    status: response.status,
    etag: response.headers.get('ETag'),
    cache: response.headers.get('Cache-Control'),
    text,
    screens:
      response.status === 200
        ? (JSON.parse(text) as { success: true; data: { screens: AppScreen[] } }).data.screens
        : [],
  };
}

/** Type a new headline on Welcome, as an admin does. */
async function draftHeadline(headline: string) {
  const { published, revision } = await getPageForEditing('app_welcome');
  const { draft } = await savePageDraft(
    'app_welcome',
    { ...published, headline },
    { draft: null, revisionRead: revision },
    EDITOR.id
  );
  return { draft: { id: draft!.id, version: draft!.version }, revisionRead: revision };
}

beforeEach(async () => {
  db.current = createContentDbFake();
  await seedPageWords(buildPagesSeed(), client());
  db.current.insert('user', EDITOR);
});

describe('GET /api/v1/app/content/screens', () => {
  it('serves each App screen’s words by id and field key, and nothing else', async () => {
    const { status, cache, screens } = await ask();
    const seeded = buildPagesSeed();

    expect(status).toBe(200);
    expect(cache).toBe('private, no-cache');
    expect(screens).toEqual(
      APP_SCREENS.map(({ id }) => ({
        id,
        revision: 1,
        words: seeded.find((page) => page.id === id)!.words,
      }))
    );
    // In the definition's order, which JSONB does not keep.
    expect(screens.map(({ words }) => Object.keys(words))).toEqual(
      APP_SCREENS.map(({ fields }) => fields.map(({ key }) => key))
    );
  });

  it('leaves out the website’s pages and the emails', async () => {
    const { text, screens } = await ask();
    for (const { id, words } of buildPagesSeed().filter((page) => !page.id.startsWith('app_'))) {
      expect(screens.map((screen) => screen.id)).not.toContain(id);
      for (const value of Object.values(words).filter((value) => value.length > 40)) {
        expect(text).not.toContain(JSON.stringify(value).slice(1, -1));
      }
    }
  });

  it('answers 304 with no body to a client that has these words', async () => {
    const { etag } = await ask();
    expect(etag).toBeTruthy();
    expect(await ask(etag!)).toMatchObject({ status: 304, text: '', cache: 'private, no-cache' });
  });

  it('never serves a draft, or who wrote it, until it is published', async () => {
    const before = await ask();
    const read = await draftHeadline('Not ready yet');
    // The draft is really there, so its absence below means something.
    expect((await getPageForEditing('app_welcome')).draft?.words.headline).toBe('Not ready yet');

    for (const url of [URL_, `${URL_}?words=draft`]) {
      const during = await ask(undefined, url);
      expect(during.text).toBe(before.text);
      expect(during.etag).toBe(before.etag);
    }
    expect((await ask(before.etag!)).status).toBe(304);

    await publishPageDraft('app_welcome', { ...read, note: 'A private note' }, EDITOR.id);
    const after = await ask(before.etag!);
    expect(after.status).toBe(200);
    expect(after.etag).not.toBe(before.etag);
    expect(after.screens[0]).toMatchObject({ revision: 2, words: { headline: 'Not ready yet' } });
    for (const secret of [EDITOR.id, EDITOR.email, 'A private note']) {
      expect(after.text).not.toContain(secret);
    }
  });

  it('serves an old version again once it is restored and published', async () => {
    const before = await ask();
    await publishPageDraft(
      'app_welcome',
      { ...(await draftHeadline('Changed')), note: null },
      EDITOR.id
    );
    const { view } = await restorePageVersion('app_welcome', 1, null, EDITOR.id);
    expect((await ask()).screens[0].words.headline).toBe('Changed');

    const { id, version } = view.draft!;
    await publishPageDraft(
      'app_welcome',
      { draft: { id, version }, revisionRead: view.revision, note: null },
      EDITOR.id
    );
    const after = await ask();
    expect(after.screens[0]).toEqual({ ...before.screens[0], revision: 3 });
  });

  it.each([
    ['has no row', async () => client().appPage.deleteMany({ where: SIGN_IN })],
    [
      'is missing a field',
      async () =>
        client().appPage.updateMany({
          where: SIGN_IN,
          data: { words: { headline: 'Only this' } },
        }),
    ],
  ])('answers 500, not a screen with a hole in it, when one %s', async (_why, breakIt) => {
    await breakIt();
    const { status, text } = await ask();
    expect(status).toBe(500);
    expect(text).not.toContain('Welcome to Lelanea');
  });
});

describe('the App’s screens', () => {
  it('cannot publish the reader’s name, which nothing on the way to the App fills in', () => {
    for (const screen of APP_SCREENS) {
      const [field] = screen.fields;
      const { words } = buildPagesSeed().find((page) => page.id === screen.id)!;
      expect(wordProblems(screen, { ...words, [field.key]: 'Hello, {{first_name}}.' })).toEqual([
        expect.stringContaining('uses the reader’s name'),
      ]);
    }
  });
});
