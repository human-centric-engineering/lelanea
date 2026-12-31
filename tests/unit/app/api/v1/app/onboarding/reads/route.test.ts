/**
 * GET /api/v1/app/onboarding/reads — the four pieces under their cards' titles
 * (t-206), from the page's published words.
 *
 * @see app/api/v1/app/onboarding/reads/route.ts
 */

import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const gate = vi.hoisted(() => ({ redirect: null as string | null }));
vi.mock('@/lib/app/gateway/gate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/app/gateway/gate')>()),
  gateRedirectFor: async () => gate.redirect,
}));
vi.mock('@/lib/auth/config', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);

import { GET } from '@/app/api/v1/app/onboarding/reads/route';
import { auth } from '@/lib/auth/config';
import { fakePageStore } from '@/tests/helpers/app/content-stores';
import { mockAuthenticatedUser, mockUnauthenticatedUser } from '@/tests/helpers/auth';

const ask = (headers: Record<string, string> = {}) =>
  GET(new NextRequest('http://localhost:3000/api/v1/app/onboarding/reads', { headers }));

beforeEach(() => {
  gate.redirect = null;
  fakePageStore().reset();
  vi.mocked(auth.api.getSession).mockResolvedValue(mockAuthenticatedUser());
});

describe('GET /api/v1/app/onboarding/reads', () => {
  it('names each piece as its card does, in the page’s order', async () => {
    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: {
        reads: [
          {
            id: 'the_heart_behind_lelanea',
            title: 'The Intention',
            line: 'The understanding from which Lelanea emerged.',
          },
          { id: 'the_mission', title: 'The Mission', line: 'What we aspire to cultivate.' },
          {
            id: 'about_the_creator',
            title: 'Meet Your Guide',
            line: 'The experiences and work behind Lelanea.',
          },
          {
            id: 'the_lineage_of_lelanea',
            title: 'The Lineage of Lelanea',
            line: 'The wisdom that informs our exploration.',
          },
        ],
      },
    });
  });

  it('answers 304 until an admin’s edit, then the new name', async () => {
    const etag = (await ask()).headers.get('etag')!;
    expect((await ask({ 'if-none-match': etag })).status).toBe(304);

    fakePageStore().edit('heart', { guide_title: 'About Lelañea' });
    const response = await ask({ 'if-none-match': etag });
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as { data: { reads: { title: string }[] } };
    expect(data.reads[2].title).toBe('About Lelañea');
  });

  it('is a 500, not an empty list, when the page has no words', async () => {
    fakePageStore().empty();
    expect((await ask()).status).toBe(500);
  });

  it('refuses anyone signed out, or not past the gate', async () => {
    gate.redirect = '/app/begin';
    expect((await ask()).status).toBe(403);
    vi.mocked(auth.api.getSession).mockResolvedValue(mockUnauthenticatedUser());
    expect((await ask()).status).toBe(401);
  });
});
