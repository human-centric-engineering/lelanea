// @vitest-environment happy-dom

/**
 * `/app/read/[id]`: each read in the workspace, her words as the seed stores
 * them, and the shell's 404 for any other document (t-103).
 *
 * FORK NOTE — the titles asserted are the Heart page's cards (t-206), read from
 * the real seed so the page and the content cannot drift apart.
 */

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/app/content/document-store', async () =>
  (await import('@/tests/helpers/app/foundational-documents')).fakeDocumentStore()
);
vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);
const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
vi.mock('next/navigation', () => ({ notFound }));

import ReadPage, { generateMetadata } from '@/app/(lelanea)/app/read/[id]/page';
import { ONBOARDING_READS } from '@/lib/app/onboarding/first-run';
import { fakePageStore } from '@/tests/helpers/app/content-stores';

const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  fakePageStore().reset();
});

describe('/app/read/[id]', () => {
  it.each([
    ['the_heart_behind_lelanea', 'The Intention'],
    ['the_mission', 'The Mission'],
    ['about_the_creator', 'Meet Your Guide'],
    ['the_lineage_of_lelanea', 'The Lineage of Lelanea'],
  ])('renders %s whole, under its card’s title', async (id, title) => {
    expect(ONBOARDING_READS).toContain(id);
    render(await ReadPage(params(id)));
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole('main').textContent?.length).toBeGreaterThan(500);
    await expect(generateMetadata(params(id))).resolves.toEqual({ title });
  });

  it('takes an admin’s edit to the card', async () => {
    fakePageStore().edit('heart', { mission_title: 'Why We Are Here' });
    render(await ReadPage(params('the_mission')));
    expect(screen.getByRole('heading', { level: 1, name: 'Why We Are Here' })).toBeInTheDocument();
    await expect(generateMetadata(params('the_mission'))).resolves.toEqual({
      title: 'Why We Are Here',
    });
  });

  it.each(['the_initiation', 'disclaimer', 'terms_of_use', 'nothing'])(
    'is the shell’s 404 for %s',
    async (id) => {
      await expect(ReadPage(params(id))).rejects.toThrow('NEXT_NOT_FOUND');
      await expect(generateMetadata(params(id))).resolves.toEqual({});
    }
  );
});
