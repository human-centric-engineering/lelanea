// @vitest-environment happy-dom

/** The list of pages, and the picture of each (f-page-editor t-200). */

import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PageFrame, previewUrl } from '@/components/app/admin/pages/page-frame';
import { PagesList } from '@/components/app/admin/pages/pages-list';
import { APP_SCREENS, PAGE_DEFINITIONS, pageDefinition } from '@/lib/app/content/page-definitions';

let fetchMock: ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;

beforeEach(() => {
  fetchMock = vi.fn(async () => new Response('<p>The page</p><script>x()</script>'));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly seen: (entries: unknown[]) => void) {}
      observe() {
        this.seen([{ contentRect: { width: 640, height: 300 } }]);
      }
      disconnect() {}
    }
  );
});
afterEach(() => vi.unstubAllGlobals());

const summary = (id: string, draft = false) => ({
  id,
  publishedAt: new Date('2026-12-30T10:00:00Z'),
  draft: draft
    ? { updatedAt: new Date('2026-12-30T11:00:00Z'), editorEmail: 'admin@example.com' }
    : null,
});

describe('PagesList', () => {
  it('groups pages by where people meet them, and says which have a draft', () => {
    render(<PagesList pages={PAGE_DEFINITIONS.map(({ id }) => summary(id, id === 'home'))} />);

    const web = screen.getByRole('region', { name: 'Desktop (web)' });
    expect(
      within(web)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual([
      '/admin/app/pages/home',
      '/admin/app/pages/data',
      '/admin/app/pages/invitation',
      '/admin/app/pages/heart',
      '/admin/app/pages/self_inquiry',
    ]);
    expect(within(web).getByText('Draft')).toBeInTheDocument();
    expect(within(web).getByText(/by admin@example\.com/)).toBeInTheDocument();
    const app = screen.getByRole('region', { name: 'App' });
    expect(
      within(app)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(APP_SCREENS.map(({ id }) => `/admin/app/pages/${id}`));
    // A picture each would use up the admin API's limit in a few visits.
    expect(fetchMock.mock.calls.filter(([url]) => url.includes('/app_'))).toEqual([]);
    expect(
      within(screen.getByRole('region', { name: 'Emails' })).getAllByRole('link')
    ).toHaveLength(2);
  });
});

describe('PagesList, before the App’s words are in the database', () => {
  it('says there are no App screens yet', () => {
    render(<PagesList pages={[summary('home')]} />);
    expect(screen.getByRole('region', { name: 'App' }).textContent).toMatch(/No App screens yet/);
  });
});

describe('PagesList, come back to', () => {
  it('says which pages have a draft now, not when the browser kept the list', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url === '/api/v1/admin/app/pages'
        ? new Response(
            JSON.stringify({ success: true, data: { pages: [summary('home', true)] } }),
            { headers: { 'content-type': 'application/json' } }
          )
        : new Response('<p>The page</p>')
    );
    render(<PagesList pages={[summary('home')]} />);
    expect(screen.queryByText('Draft')).toBeNull();
    expect(await screen.findByText('Draft')).toBeInTheDocument();
  });
});

describe('PageFrame', () => {
  it('asks for a web page at its own address, and an email from the admin API', () => {
    expect(previewUrl({ id: 'data', path: '/data' })).toBe('/data?words=draft');
    // A stage of the introduction has no public address, and one for the editor.
    expect(previewUrl(pageDefinition('invitation')!)).toBe(
      '/app/introduction/invitation?words=draft'
    );
    expect(previewUrl({ id: 'welcome_email' })).toBe(
      '/api/v1/admin/app/pages/welcome_email/preview'
    );
  });

  it('draws the page at the screen’s width, scaled to fit, without its scripts', async () => {
    render(<PageFrame page={{ id: 'home', path: '/' }} screen="computer" title="Home" />);
    const frame = await screen.findByTitle('Home');
    expect(frame.style.width).toBe('1280px');
    expect(frame.style.transform).toContain('scale(0.5)');
    expect(frame.getAttribute('srcdoc')).toContain('The page');
    expect(frame.getAttribute('srcdoc')).not.toContain('<script');
  });

  it('says when the page did not load', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }));
    render(<PageFrame page={{ id: 'home', path: '/' }} screen="phone" title="Home" />);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/still change its words in the list/)
    );
  });
});
