/** The two admin pages: what each reads, and what a failed read says (f-page-editor t-200). */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const api = vi.hoisted(() => ({ serverFetch: vi.fn(), parseApiResponse: vi.fn() }));
vi.mock('@/lib/api/server-fetch', () => api);
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('@/components/app/admin/pages/page-editor', () => ({
  PageEditor: ({ page, initialView }: { page: { name: string }; initialView: object }) => (
    <p>
      Editing {page.name} {JSON.stringify(initialView)}
    </p>
  ),
}));
vi.mock('@/components/app/admin/pages/pages-list', () => ({
  PagesList: ({ pages }: { pages: object[] }) => <p>Listed {pages.length}</p>,
}));

import PagesAdminPage from '@/app/admin/app/pages/page';
import PageEditorPage, { generateMetadata } from '@/app/admin/app/pages/[id]/page';

const props = (id: string) => ({ params: Promise.resolve({ id }) });
const answers = (data: unknown) => {
  api.serverFetch.mockResolvedValue({ ok: true });
  api.parseApiResponse.mockResolvedValue({ success: true, data });
};

beforeEach(() => vi.clearAllMocks());

describe('the list', () => {
  it('shows the pages it read', async () => {
    answers({ pages: [{}, {}] });
    expect(renderToStaticMarkup(await PagesAdminPage())).toContain('Listed 2');
  });

  it('says so when the server refused, or answered with an error', async () => {
    api.serverFetch.mockResolvedValue({ ok: false });
    expect(renderToStaticMarkup(await PagesAdminPage())).toContain('The pages did not load');
    api.serverFetch.mockResolvedValue({ ok: true });
    api.parseApiResponse.mockResolvedValue({ success: false, error: { message: 'No' } });
    expect(renderToStaticMarkup(await PagesAdminPage())).toContain('The pages did not load');
  });

  it('says so when they did not load', async () => {
    api.serverFetch.mockRejectedValue(new Error('down'));
    expect(renderToStaticMarkup(await PagesAdminPage())).toContain('The pages did not load');
  });
});

describe('one page', () => {
  it('opens the editor on what it read, and is titled for it', async () => {
    answers({ page: { revision: 3 } });
    const html = renderToStaticMarkup(await PageEditorPage(props('home')));
    expect(api.serverFetch).toHaveBeenCalledWith('/api/v1/admin/app/pages/home');
    expect(html).toContain('Editing Home');
    expect(await generateMetadata(props('home'))).toEqual({ title: 'Edit Home' });
  });

  it('is not found when there is no such page', async () => {
    await expect(PageEditorPage(props('nope'))).rejects.toThrow('NOT_FOUND');
    expect(await generateMetadata(props('nope'))).toEqual({ title: 'Edit page' });
  });

  it('says so when it did not load', async () => {
    api.serverFetch.mockResolvedValue({ ok: false });
    expect(renderToStaticMarkup(await PageEditorPage(props('home')))).toContain(
      'Home did not load'
    );
  });
});
