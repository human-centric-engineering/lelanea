/** A document's own admin page: what it reads, and what a failed read says (f-page-editor t-201). */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const api = vi.hoisted(() => ({ serverFetch: vi.fn(), parseApiResponse: vi.fn() }));
vi.mock('@/lib/api/server-fetch', () => api);
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('@/components/app/admin/documents/document-editor', () => ({
  DocumentEditor: ({ initialView }: { initialView: object }) => (
    <p>Editing {JSON.stringify(initialView)}</p>
  ),
}));

import DocumentEditorPage from '@/app/admin/app/content/documents/[id]/page';

const show = async (id = 'the_mission') =>
  renderToStaticMarkup(await DocumentEditorPage({ params: Promise.resolve({ id }) }));

beforeEach(() => vi.clearAllMocks());

describe('a document’s page', () => {
  it('opens the editor on what it read', async () => {
    api.serverFetch.mockResolvedValue({ ok: true, status: 200 });
    api.parseApiResponse.mockResolvedValue({ success: true, data: { document: { revision: 3 } } });
    expect(await show()).toContain('Editing');
    expect(api.serverFetch).toHaveBeenCalledWith('/api/v1/admin/app/documents/the_mission');
  });

  it('is not found when there is no such document', async () => {
    api.serverFetch.mockResolvedValue({ ok: false, status: 404 });
    await expect(show('nope')).rejects.toThrow('NOT_FOUND');
  });

  it('says so when it did not load, however that failed', async () => {
    api.serverFetch.mockResolvedValue({ ok: false, status: 500 });
    expect(await show()).toContain('This document did not load');
    api.serverFetch.mockResolvedValue({ ok: true, status: 200 });
    api.parseApiResponse.mockResolvedValue({ success: false, error: { message: 'No' } });
    expect(await show()).toContain('This document did not load');
    api.serverFetch.mockRejectedValue(new Error('down'));
    expect(await show()).toContain('This document did not load');
  });
});
