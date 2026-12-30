/**
 * Who sees a draft on the real page (f-page-editor t-200): an admin who asked,
 * and nobody else. The session is the only thing stubbed.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';

import { createContentDbFake, type ContentDbFake } from '@/tests/helpers/app/content-db-fake';
import {
  mockAdminUser,
  mockAuthenticatedUser,
  mockUnauthenticatedUser,
} from '@/tests/helpers/auth';

const db = vi.hoisted(() => ({ current: null as ContentDbFake | null }));
vi.mock('@/lib/db/client', () => ({
  prisma: new Proxy({}, { get: (_target, key) => db.current?.client[key as string] }),
}));
vi.mock('@/lib/auth/config', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));

import { auth } from '@/lib/auth/config';
import { savePageDraft } from '@/lib/app/content/admin/page-editor';
import { getShownWords } from '@/lib/app/content/page-preview';
import { getPageWords, seedPageWords } from '@/lib/app/content/page-store';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const DRAFT = 'Only an admin sees this.';
const asking = Promise.resolve({ words: 'draft' });

beforeEach(async () => {
  vi.clearAllMocks();
  db.current = createContentDbFake();
  await seedPageWords(buildPagesSeed(), db.current.client as unknown as PrismaClient);
  await savePageDraft(
    'home',
    { ...(await getPageWords('home')), headline: DRAFT },
    { draft: null, revisionRead: 1 },
    'a1'
  );
});

describe('getShownWords', () => {
  it.each([
    ['a signed-out visitor', mockUnauthenticatedUser()],
    ['a member who is not an admin', mockAuthenticatedUser('USER')],
  ])('gives %s the published words, unmarked, with the flag set', async (_who, session) => {
    vi.mocked(auth.api.getSession).mockResolvedValue(session);
    const { words, marks } = await getShownWords('home', asking);

    expect(words).toEqual(await getPageWords('home'));
    expect(JSON.stringify(words)).not.toContain(DRAFT);
    expect({ ...marks.field('headline'), ...marks.borrowed('journey') }).toEqual({});
    // An empty field draws nothing for them.
    expect(marks.paragraphs('')).toEqual([]);
    expect(marks.paragraphs('One\n\nTwo')).toEqual(['One', 'Two']);
  });

  it('gives an admin who asked the draft, marked', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(mockAdminUser());
    const { words, marks } = await getShownWords('home', asking);

    expect(words.headline).toBe(DRAFT);
    expect(marks.field('headline')).toEqual({ 'data-page-field': 'headline' });
    expect(marks.borrowed('journey')).toEqual({ 'data-page-borrowed': 'journey' });
    // Somewhere to type in a field that is empty.
    expect(marks.paragraphs(' ')).toEqual(['']);
    expect(marks.paragraphs('One\n\nTwo')).toEqual(['One', 'Two']);
  });

  it.each([undefined, Promise.resolve({}), Promise.resolve({ words: ['draft', 'x'] })])(
    'gives an admin who did not ask the published words, and never reads the session',
    async (searchParams) => {
      const { words } = await getShownWords('home', searchParams);
      expect(words.headline).not.toBe(DRAFT);
      expect(auth.api.getSession).not.toHaveBeenCalled();
    }
  );
});
