/**
 * The page editor's routes and the service under them (f-page-editor t-200),
 * against the in-memory database: only the session and the audit logger are
 * stubbed. Covers the guard, both locks, what publishing refuses, and what is
 * audited.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { NextRequest } from 'next/server';

import { createContentDbFake, type ContentDbFake } from '@/tests/helpers/app/content-db-fake';
import {
  mockAdminUser,
  mockAuthenticatedUser,
  mockUnauthenticatedUser,
} from '@/tests/helpers/auth';

const db = vi.hoisted(() => ({ current: null as ContentDbFake | null }));
const audit = vi.hoisted(() => ({ logAdminAction: vi.fn() }));

vi.mock('@/lib/db/client', () => ({
  prisma: new Proxy({}, { get: (_target, key) => db.current?.client[key as string] }),
}));
vi.mock('@/lib/auth/config', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));
vi.mock('@/lib/orchestration/audit/admin-audit-logger', () => audit);

import { auth } from '@/lib/auth/config';
import { GET as list } from '@/app/api/v1/admin/app/pages/route';
import { GET as read } from '@/app/api/v1/admin/app/pages/[id]/route';
import { DELETE as discard, PUT as save } from '@/app/api/v1/admin/app/pages/[id]/draft/route';
import { POST as publish } from '@/app/api/v1/admin/app/pages/[id]/publish/route';
import { GET as history } from '@/app/api/v1/admin/app/pages/[id]/history/route';
import { POST as restore } from '@/app/api/v1/admin/app/pages/[id]/restore/route';
import { GET as preview } from '@/app/api/v1/admin/app/pages/[id]/preview/route';
import type {
  PageEditorView,
  PageRevisionEntry,
  PageSummary,
} from '@/lib/app/content/admin/page-editor';
import { APP_SCREENS, PAGE_DEFINITIONS, pageDefinition } from '@/lib/app/content/page-definitions';
import { env } from '@/lib/env';
import { getPageWords, seedPageWords } from '@/lib/app/content/page-store';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const BASE = 'https://lelanea.com/api/v1/admin/app/pages';

function req(method: string, path = '', body?: unknown): NextRequest {
  const request = new Request(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return Object.assign(request, { nextUrl: new URL(request.url) }) as unknown as NextRequest;
}

const of = (id: string) => ({ params: Promise.resolve({ id }) });

async function answer<T>(response: Response) {
  const body = (await response.json()) as {
    data?: T;
    error?: { message: string; details?: { reason?: string } };
  };
  return { status: response.status, data: body.data as T, error: body.error };
}

const getPage = async (id = 'home') =>
  (await answer<{ page: PageEditorView }>(await read(req('GET', `/${id}`), of(id)))).data.page;

/** The draft there is now, as if it had been read at `version`. */
async function draftAt(version: number, id = 'home') {
  return { id: (await getPage(id)).draft?.id ?? 'no-draft', version };
}

async function saveWords(
  words: Record<string, string>,
  version: number | null,
  id = 'home',
  revisionRead?: number
) {
  const { published, revision } = await getPage(id);
  const draft = version === null ? null : await draftAt(version, id);
  return answer<{ page: PageEditorView }>(
    await save(
      req('PUT', `/${id}/draft`, {
        words: { ...published, ...words },
        draft,
        revisionRead: revisionRead ?? revision,
      }),
      of(id)
    )
  );
}

const publishDraft = async (
  { version, ...body }: { version: number; revisionRead: number; note?: string },
  id = 'home'
) =>
  answer<{ page: PageEditorView }>(
    await publish(
      req('POST', `/${id}/publish`, { ...body, draft: await draftAt(version, id) }),
      of(id)
    )
  );

const discardDraft = (draft: { id: string; version: number }) =>
  discard(
    req('DELETE', `/home/draft?draftId=${draft.id}&draftVersion=${draft.version}`),
    of('home')
  );

/** Change a stored row as something other than the editor would. */
async function change(
  model: 'appPage' | 'appPageRevision',
  where: Record<string, unknown>,
  data: Record<string, unknown>
) {
  const client = db.current!.client as Record<
    string,
    { updateMany: (args: unknown) => Promise<{ count: number }> }
  >;
  expect((await client[model].updateMany({ where, data })).count).toBe(1);
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.mocked(auth.api.getSession).mockResolvedValue(mockAdminUser());
  db.current = createContentDbFake();
  await seedPageWords(buildPagesSeed(), db.current.client as unknown as PrismaClient);
});

describe('the guard', () => {
  it.each([
    ['nobody', mockUnauthenticatedUser(), 401],
    ['a member', mockAuthenticatedUser('USER'), 403],
  ])('refuses %s on every route', async (_who, session, status) => {
    vi.mocked(auth.api.getSession).mockResolvedValue(session);
    const context = of('home');
    const responses = await Promise.all([
      list(req('GET')),
      read(req('GET', '/home'), context),
      save(req('PUT', '/home/draft', {}), context),
      discard(req('DELETE', '/home/draft?draftId=d&draftVersion=1'), context),
      publish(req('POST', '/home/publish', {}), context),
      history(req('GET', '/home/history'), context),
      restore(req('POST', '/home/restore', {}), context),
      preview(req('GET', '/welcome_email/preview'), of('welcome_email')),
    ]);
    expect(responses.map((response) => response.status)).toEqual(responses.map(() => status));
    expect(db.current!.rows('appContentDraft')).toEqual([]);
  });
});

describe('a draft', () => {
  it('keeps the words, tidied, and changes nothing a visitor reads', async () => {
    const before = await getPageWords('home');
    const first = await saveWords({ headline: 'A new\nheadline ' }, null);

    expect(first.data.page.draft).toMatchObject({ version: 1, behind: false });
    expect(first.data.page.draft?.words.headline).toBe('A new headline');
    expect(await getPageWords('home')).toEqual(before);
    expect(audit.logAdminAction).not.toHaveBeenCalled();

    const second = await saveWords({ headline: 'Another' }, 1);
    expect(second.data.page.draft).toMatchObject({ version: 2 });
  });

  it('is listed with the page it belongs to', async () => {
    await saveWords({ headline: 'New' }, null);
    const { data } = await answer<{ pages: PageSummary[] }>(await list(req('GET')));

    expect(data.pages.map((page) => page.id)).toEqual(PAGE_DEFINITIONS.map((page) => page.id));
    expect(data.pages.filter((page) => page.draft !== null).map((page) => page.id)).toEqual([
      'home',
    ]);
  });

  it.each([
    ['an older draft', 1],
    ['no draft, when there is one now', null],
  ])('refuses a save made from %s, says what to do, and loses nothing', async (_what, read) => {
    await saveWords({ headline: 'First' }, null);
    await saveWords({ headline: 'Second' }, 1);

    const refused = await saveWords({ headline: 'Stale' }, read);

    expect(refused.status).toBe(409);
    expect(refused.error).toMatchObject({
      message: expect.stringMatching(/nothing was saved.*reload/i),
      details: { reason: 'draft_moved' },
    });
    expect((await getPage()).draft?.words.headline).toBe('Second');
  });

  it('goes away when its words are what is published again', async () => {
    await saveWords({ headline: 'New' }, null);
    const { data } = await saveWords({}, 1);

    expect(data.page.draft).toBeNull();
    expect(db.current!.rows('appContentDraft')).toEqual([]);
  });

  it('does not take a save that matches the page over a draft it never read', async () => {
    await saveWords({ headline: 'New' }, null);
    expect((await saveWords({}, null)).status).toBe(409);
    expect((await getPage()).draft?.words.headline).toBe('New');
  });

  it('refuses words that are not this page’s fields, rather than blanking one', async () => {
    const response = await answer(
      await save(
        req('PUT', '/home/draft', {
          words: { headline: 'Only this' },
          draft: null,
          revisionRead: 1,
        }),
        of('home')
      )
    );
    expect(response.status).toBe(400);
    expect(response.error?.message).toMatch(/Reload the page/);
  });

  it('is discarded, audited, and leaves the published words', async () => {
    await saveWords({ headline: 'New' }, null);
    const read = await draftAt(1);
    expect((await discardDraft({ ...read, version: 7 })).status).toBe(409);
    for (const query of ['', '?draftVersion=1', `?draftId=${read.id}`]) {
      expect((await discard(req('DELETE', `/home/draft${query}`), of('home'))).status).toBe(400);
    }
    expect(audit.logAdminAction).not.toHaveBeenCalled();

    const response = await discardDraft(read);
    expect(response.status).toBe(200);
    expect((await getPage()).draft).toBeNull();
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'app_page.draft.discard',
        metadata: { draftVersion: 1, changedFields: ['headline'] },
      })
    );
    expect((await discardDraft(read)).status).toBe(409);
  });

  it('is not started from words published before the ones there now', async () => {
    // Another admin publishes while this one's page is open, with no draft left behind.
    const readBefore = await getPageWords('home');
    await saveWords({ quote: 'Theirs, published.' }, null);
    await publishDraft({ version: 1, revisionRead: 1 });

    const refused = await answer(
      await save(
        req('PUT', '/home/draft', {
          words: { ...readBefore, headline: 'Mine' },
          draft: null,
          revisionRead: 1,
        }),
        of('home')
      )
    );

    expect(refused.status).toBe(409);
    expect(refused.error?.details?.reason).toBe('revision_moved');
    expect((await getPage()).draft).toBeNull();
  });

  it('goes on being saved when the published words change under it', async () => {
    await saveWords({ headline: 'Mine' }, null);
    await change('appPage', { slug: 'home' }, { revision: 2 });
    const { status, data } = await saveWords({ headline: 'Mine still' }, 1, 'home', 1);
    expect(status).toBe(200);
    expect(data.page.draft).toMatchObject({ version: 2, behind: true });
  });

  it('is not mistaken for the page’s next draft, whose versions start at 1 again', async () => {
    await saveWords({ headline: 'First draft' }, null);
    const first = await draftAt(1);
    await discardDraft(first);
    await saveWords({ headline: 'Second draft' }, null);
    expect((await getPage()).draft?.version).toBe(1);

    const words = { ...(await getPageWords('home')), headline: 'Stale' };
    const stale = [
      save(req('PUT', '/home/draft', { words, draft: first, revisionRead: 1 }), of('home')),
      publish(req('POST', '/home/publish', { draft: first, revisionRead: 1 }), of('home')),
      restore(req('POST', '/home/restore', { revision: 1, draft: first }), of('home')),
      discardDraft(first),
    ];
    for (const response of stale) {
      const { status, error } = await answer(await response);
      expect([status, error?.details?.reason]).toEqual([409, 'draft_moved']);
    }
    expect((await getPage()).draft?.words.headline).toBe('Second draft');
    expect((await getPage()).revision).toBe(1);
  });
});

describe('publishing', () => {
  it('makes the draft what everyone reads, keeps the note, and is audited', async () => {
    const old = (await getPageWords('home')).headline;
    await saveWords({ headline: 'Published' }, null);

    const { status, data } = await publishDraft({
      version: 1,
      revisionRead: 1,
      note: '  Shorter  ',
    });

    expect(status).toBe(200);
    expect(data.page).toMatchObject({ revision: 2, draft: null });
    expect((await getPageWords('home')).headline).toBe('Published');
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'app_page.publish',
        changes: { headline: { from: old, to: 'Published' } },
        metadata: { revision: 2, note: 'Shorter' },
      })
    );
    const { data: past } = await answer<{ versions: PageRevisionEntry[] }>(
      await history(req('GET', '/home/history'), of('home'))
    );
    expect(past.versions.map((version) => [version.revision, version.note])).toEqual([
      [2, 'Shorter'],
      [1, null],
    ]);
  });

  it('refuses words that outgrow their place, naming the field, and publishes nothing', async () => {
    await saveWords({ headline: 'x'.repeat(90) }, null);
    const refused = await publishDraft({ version: 1, revisionRead: 1 });

    expect(refused.status).toBe(409);
    expect(refused.error?.message).toMatch(/"Headline" is 10 characters longer/);
    expect((await getPage()).revision).toBe(1);
    expect((await getPage()).draft).not.toBeNull();
    expect(audit.logAdminAction).not.toHaveBeenCalled();
  });

  it('refuses a draft saved since the review, or none at all', async () => {
    expect((await publishDraft({ version: 1, revisionRead: 1 })).status).toBe(409);
    await saveWords({ headline: 'Reviewed' }, null);
    await saveWords({ headline: 'Not reviewed' }, 1);
    expect((await publishDraft({ version: 1, revisionRead: 1 })).error?.details?.reason).toBe(
      'draft_moved'
    );
  });

  it('refuses when the published words changed since the review, and says so on the draft', async () => {
    await saveWords({ headline: 'Mine' }, null);
    // As a content import does, with the draft open.
    await change('appPage', { slug: 'home' }, { revision: 2 });

    expect((await getPage()).draft?.behind).toBe(true);
    expect((await publishDraft({ version: 1, revisionRead: 1 })).error?.details?.reason).toBe(
      'revision_moved'
    );
  });

  it('refuses a draft that has come to say what the page already says', async () => {
    await saveWords({ headline: 'Mine' }, null);
    const words = { ...(await getPageWords('home')), headline: 'Mine' };
    await change('appPage', { slug: 'home' }, { words });
    expect((await publishDraft({ version: 1, revisionRead: 1 })).error?.details?.reason).toBe(
      'nothing_to_publish'
    );
  });
});

describe('restoring', () => {
  it('puts the old words in the draft, to publish as a new version', async () => {
    const original = (await getPageWords('home')).headline;
    await saveWords({ headline: 'Second' }, null);
    await publishDraft({ version: 1, revisionRead: 1 });
    audit.logAdminAction.mockClear();

    const { data } = await answer<{ page: PageEditorView }>(
      await restore(req('POST', '/home/restore', { revision: 1, draft: null }), of('home'))
    );

    expect(data.page.draft?.words.headline).toBe(original);
    expect((await getPageWords('home')).headline).toBe('Second');
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'app_page.restore' })
    );

    await publishDraft({ version: 1, revisionRead: 2 });
    expect((await getPageWords('home')).headline).toBe(original);
    expect((await getPage()).revision).toBe(3);
  });

  it('refuses to restore what is published already, and leaves the draft alone', async () => {
    const { words } = db.current!.rows('appPageRevision').find((row) => row.pageSlug === 'home')!;
    const { headline, ...others } = words as Record<string, string>;
    // Only tidying tells it from the published words.
    await change(
      'appPageRevision',
      { pageSlug: 'home' },
      { words: { ...others, headline: ` ${headline} ` } }
    );
    await saveWords({ headline: 'Ours' }, null);
    const { draft } = await getPage();
    const refused = await answer(
      await restore(
        req('POST', '/home/restore', { revision: 1, draft: await draftAt(1) }),
        of('home')
      )
    );
    expect(refused.status).toBe(409);
    expect(refused.error?.details?.reason).toBe('nothing_to_restore');
    expect((await getPage()).draft).toEqual(draft);
  });

  it('fills a field added since with the published words', async () => {
    const version = db.current!.rows('appPageRevision').find((row) => row.pageSlug === 'home')!;
    const { quote: _gone, ...older } = version.words as Record<string, string>;
    await change(
      'appPageRevision',
      { pageSlug: 'home' },
      { words: { ...older, headline: 'Older', retired_field: 'x' } }
    );

    const { data } = await answer<{ page: PageEditorView }>(
      await restore(req('POST', '/home/restore', { revision: 1, draft: null }), of('home'))
    );
    expect(data.page.draft?.words).toEqual({
      ...(await getPageWords('home')),
      headline: 'Older',
    });
  });

  it('answers 404 for a version there never was', async () => {
    const response = await restore(
      req('POST', '/home/restore', { revision: 9, draft: null }),
      of('home')
    );
    expect(response.status).toBe(404);
  });
});

describe('the Invitation, a page with no public address', () => {
  it('is edited, published and restored like any other', async () => {
    const before = await getPageWords('invitation');
    await saveWords({ welcome: 'Hello, [First Name]' }, null, 'invitation');
    expect(await getPageWords('invitation')).toEqual(before);

    const published = await publishDraft({ version: 1, revisionRead: 1 }, 'invitation');
    expect(published.status).toBe(200);
    expect((await getPageWords('invitation')).welcome).toBe('Hello, {{first_name}}');

    await restore(
      req('POST', '/invitation/restore', { revision: 1, draft: null }),
      of('invitation')
    );
    await publishDraft({ version: 1, revisionRead: 2 }, 'invitation');
    expect(await getPageWords('invitation')).toEqual(before);
  });
});

describe('a page that is not there', () => {
  it('is a 404: one the code does not have, and one with no row', async () => {
    expect((await read(req('GET', '/nope'), of('nope'))).status).toBe(404);
    db.current = createContentDbFake();
    expect((await read(req('GET', '/home'), of('home'))).status).toBe(404);
    expect((await answer<{ pages: unknown[] }>(await list(req('GET')))).data.pages).toEqual([]);
  });
});

describe('an email’s or App screen’s preview', () => {
  it.each([
    ['welcome_email', 'greeting', 'Hello, [First Name].'],
    ['waitlist_email', 'message', 'A drafted message.'],
  ])('shows the %s draft with its words marked', async (id, key, typed) => {
    await saveWords({ [key]: typed }, null, id);
    const response = await preview(req('GET', `/${id}/preview`), of(id));

    expect(response.headers.get('content-type')).toMatch(/text\/html/);
    expect(response.headers.get('cache-control')).toMatch(/no-store/);
    const html = await response.text();
    expect(html).toContain(`data-page-field="${key}"`);
    // The reader's name as an admin types it, not `{{first_name}}`.
    expect(html).toContain(typed.replace('[First Name].', ''));
    expect(html).not.toContain('{{');
    // The configured address, not the one this request arrived at.
    expect(html).toContain(`${env.BETTER_AUTH_URL}/lotus-mark.png`);
  });

  it.each(['welcome_email', 'waitlist_email'])(
    'keeps a place to type in every field of %s, when all are empty',
    async (id) => {
      const fields = PAGE_DEFINITIONS.find((page) => page.id === id)!.fields;
      await saveWords(Object.fromEntries(fields.map(({ key }) => [key, ''])), null, id);
      const html = await (await preview(req('GET', `/${id}/preview`), of(id))).text();
      for (const { key } of fields) expect(html).toContain(`data-page-field="${key}"`);
    }
  );

  it.each(APP_SCREENS.map(({ id }) => id))(
    'sketches %s on a phone, saying it is a sketch, with a place for every field',
    async (id) => {
      const { fields, name } = pageDefinition(id)!;
      await saveWords(Object.fromEntries(fields.map(({ key }) => [key, ''])), null, id);
      const response = await preview(req('GET', `/${id}/preview`), of(id));

      expect(response.headers.get('cache-control')).toMatch(/no-store/);
      const html = (await response.text()).replaceAll('<!-- -->', '');
      expect(html).toContain(`A sketch of “${name}”, not the real screen</p>`);
      expect([...html.matchAll(/data-page-field="([^"]+)"/g)].map((mark) => mark[1])).toEqual(
        fields.map(({ key }) => key)
      );
    }
  );

  it('draws an App screen’s draft: each paragraph its own place, bold as bold', async () => {
    await saveWords({ intro: 'One **bold** word.\n\nTwo.' }, null, 'app_welcome');
    const html = await (await preview(req('GET', '/p'), of('app_welcome'))).text();
    const intro = [...html.matchAll(/data-page-field="intro"[^>]*>(.*?)<\/p>/g)];
    expect(intro.map((paragraph) => paragraph[1])).toEqual([
      expect.stringMatching(/^One <strong[^>]*>bold<\/strong> word\.$/),
      'Two.',
    ]);
  });

  it('is not for a web page, or a page there is not', async () => {
    expect((await preview(req('GET', '/x/preview'), of('x'))).status).toBe(404);
    expect((await preview(req('GET', '/home/preview'), of('home'))).status).toBe(404);
    expect((await preview(req('GET', '/p'), of('invitation'))).status).toBe(404);
  });
});
