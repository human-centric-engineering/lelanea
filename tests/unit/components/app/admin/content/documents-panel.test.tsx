// @vitest-environment happy-dom

/**
 * Her foundational documents, edited (f-content-seeds t-91): the collection
 * meta, reading order, and the list each document's own editor opens from.
 *
 * `fetch` is mocked at the boundary, and `useRouter` is replaced with
 * `createMockRouter` (never hand-rolled — the repo scans for that), the same
 * shape `tests/unit/components/app/admin/slot-definitions.test.tsx` and the
 * agent-form component tests use.
 *
 * @see components/app/admin/content/documents-panel.tsx
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DocumentsPanel } from '@/components/app/admin/content/documents-panel';
import { contentItemEndpoint, contentOrderEndpoint } from '@/lib/app/content/admin/endpoint';
import type { SectionReader } from '@/lib/app/content/admin/readers';
import type { DocumentsAdminView } from '@/lib/app/content/admin/documents';

const mockRefresh = vi.fn();
const kept = vi.hoisted(() => ({ changed: false }));
vi.mock('@/components/app/admin/drafts/use-draft', () => ({
  draftsKept: () => Promise.resolve(kept.changed),
}));

vi.mock('next/navigation', async () => {
  const { createMockRouter } = await import('@/tests/types/mocks');
  return {
    useRouter: () => createMockRouter({ refresh: mockRefresh }),
  };
});

function ok(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function refused(status: number, message: string, details?: unknown) {
  return new Response(
    JSON.stringify({ success: false, error: { code: 'CONFLICT', message, details } }),
    { status, headers: { 'content-type': 'application/json' } }
  );
}

/** What the browser actually sent on call `index`. */
function sent(index = 0) {
  const call = fetchMock.mock.calls[index] as [string, RequestInit & { body?: string }];
  return {
    url: call[0],
    method: call[1]?.method,
    body: call[1]?.body === undefined ? undefined : (JSON.parse(call[1].body) as unknown),
  };
}

const LOCKED: SectionReader = {
  document: 'doc-ack',
  section: 'welcome',
  readers: ['the welcome email'],
};

type ListedDocument = DocumentsAdminView['documents'][number];

const DOC_ACK: ListedDocument = {
  id: 'doc-ack',
  title: 'The Initiation',
  subtitle: 'A subtitle.',
  category: 'onboarding',
  surface: 'first_run_welcome',
  requiresAcknowledgement: true,
  placeholders: ['first_name'],
  renderStyle: 'cadence',
  renderNote: 'One paragraph per line.',
  version: '1.1',
  locale: 'en-US',
  revision: 3,
  sections: ['welcome', 'invitation'],
  blockCount: 2,
  blocks: [
    { type: 'paragraph', text: 'First line.', section: 'welcome' },
    { type: 'paragraph', text: 'Second line.', section: null },
  ],
  position: 0,
  readers: [],
  lockedSections: [LOCKED],
  draft: { updatedAt: new Date('2026-12-30T10:00:00Z'), editorEmail: 'admin@example.com' },
};

const DOC_PLAIN: ListedDocument = {
  id: 'doc-plain',
  title: 'The Mission',
  subtitle: null,
  category: 'about',
  surface: 'mission_page',
  requiresAcknowledgement: false,
  placeholders: [],
  renderStyle: null,
  renderNote: null,
  version: '1',
  locale: 'en-US',
  revision: 1,
  sections: [],
  blockCount: 1,
  blocks: [{ type: 'paragraph', text: 'Only paragraph.', section: null }],
  position: 1,
  readers: [
    'the mission page (/mission)',
    'the public content API (/api/v1/app/content/documents)',
  ],
  lockedSections: [],
  draft: null,
};

const COLLECTION = {
  id: 'collection-1',
  title: 'Foundational documents',
  version: '2.0',
  locale: 'en-US',
  updatedAt: '2026-09-01T00:00:00.000Z',
};

const VIEW: DocumentsAdminView = {
  seeded: true,
  collection: COLLECTION,
  documents: [DOC_ACK, DOC_PLAIN],
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  mockRefresh.mockClear();
  kept.changed = false;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('before the seed has run', () => {
  it('says so, and offers nothing to edit', () => {
    render(<DocumentsPanel initialView={{ seeded: false, collection: null, documents: [] }} />);

    expect(screen.getByText(/have not been seeded yet/)).toBeInTheDocument();
    expect(screen.getByText('npm run db:seed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save collection' })).toBeNull();
  });

  it('says so too when seeded is true but the collection row itself is missing', () => {
    render(<DocumentsPanel initialView={{ seeded: true, collection: null, documents: [] }} />);

    expect(screen.getByText(/have not been seeded yet/)).toBeInTheDocument();
  });
});

describe('the document list', () => {
  it('shows each document with its category, version, revision and the gate badge only where it applies', () => {
    render(<DocumentsPanel initialView={VIEW} />);

    const ackRow = screen.getByRole('link', { name: 'The Initiation' }).closest('li');
    expect(ackRow).not.toBeNull();
    if (!ackRow) throw new Error('unreachable');
    expect(within(ackRow).getByText('onboarding')).toBeInTheDocument();
    expect(within(ackRow).getByText('v1.1')).toBeInTheDocument();
    expect(within(ackRow).getByText('revision 3')).toBeInTheDocument();
    expect(within(ackRow).getByText('people agree to it')).toBeInTheDocument();
    expect(within(ackRow).getByText('doc-ack')).toBeInTheDocument();

    const plainRow = screen.getByRole('link', { name: 'The Mission' }).closest('li');
    if (!plainRow) throw new Error('unreachable');
    expect(within(plainRow).queryByText('people agree to it')).toBeNull();
  });
});

describe('the collection meta', () => {
  it('is prefilled from the loaded row, and saves the edited fields plus its own updatedAt lock', async () => {
    const user = userEvent.setup();
    render(<DocumentsPanel initialView={VIEW} />);

    expect(screen.getByLabelText('Title')).toHaveValue('Foundational documents');
    await user.clear(screen.getByLabelText('Title'));
    await user.type(screen.getByLabelText('Title'), 'Renamed collection');
    await user.clear(screen.getByLabelText('Version'));
    await user.type(screen.getByLabelText('Version'), '2.1');
    await user.clear(screen.getByLabelText('Locale'));
    await user.type(screen.getByLabelText('Locale'), 'en-GB');

    fetchMock.mockResolvedValueOnce(ok({ changed: ['title', 'version', 'locale'] }));
    await user.click(screen.getByRole('button', { name: 'Save collection' }));

    expect(sent().url).toBe(contentItemEndpoint('documents', 'collection', 'collection-1'));
    expect(sent().method).toBe('PUT');
    expect(sent().body).toEqual({
      title: 'Renamed collection',
      version: '2.1',
      locale: 'en-GB',
      updatedAt: '2026-09-01T00:00:00.000Z',
    });
    expect(await screen.findByText('Saved the collection.')).toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('refills from a newer collection after a refresh, so a save cannot put old values back', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<DocumentsPanel initialView={VIEW} />);

    const imported = {
      ...VIEW,
      collection: { ...COLLECTION, locale: 'en-GB', updatedAt: '2026-09-02T00:00:00.000Z' },
    };
    rerender(<DocumentsPanel initialView={imported} />);
    expect(screen.getByLabelText('Locale')).toHaveValue('en-GB');

    await user.clear(screen.getByLabelText('Title'));
    await user.type(screen.getByLabelText('Title'), 'Renamed collection');
    fetchMock.mockResolvedValueOnce(ok({ changed: ['title'] }));
    await user.click(screen.getByRole('button', { name: 'Save collection' }));

    expect(sent().body).toEqual({
      title: 'Renamed collection',
      version: '2.0',
      locale: 'en-GB',
      updatedAt: '2026-09-02T00:00:00.000Z',
    });
  });

  it('says plainly when nothing had changed, rather than claiming a save', async () => {
    const user = userEvent.setup();
    render(<DocumentsPanel initialView={VIEW} />);

    fetchMock.mockResolvedValueOnce(ok({ changed: [] }));
    await user.click(screen.getByRole('button', { name: 'Save collection' }));

    expect(await screen.findByText('Nothing had changed.')).toBeInTheDocument();
  });

  it('shows the route’s stale-row refusal and does not refresh', async () => {
    const user = userEvent.setup();
    render(<DocumentsPanel initialView={VIEW} />);

    fetchMock.mockResolvedValueOnce(
      refused(409, 'The collection was changed by someone else since you opened it.')
    );
    await user.click(screen.getByRole('button', { name: 'Save collection' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/changed by someone else/);
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});

describe('reordering documents', () => {
  it('sends the new order with each id’s loaded revision, and reports success', async () => {
    const user = userEvent.setup();
    render(<DocumentsPanel initialView={VIEW} />);

    expect(screen.getByRole('button', { name: 'Move The Initiation up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move The Mission down' })).toBeDisabled();

    fetchMock.mockResolvedValueOnce(ok({ moved: 2 }));
    await user.click(screen.getByRole('button', { name: 'Move The Mission up' }));

    expect(sent().url).toBe(contentOrderEndpoint('documents'));
    expect(sent().method).toBe('PUT');
    expect(sent().body).toEqual({
      order: [
        { id: 'doc-plain', revision: 1 },
        { id: 'doc-ack', revision: 3 },
      ],
    });
    expect(await screen.findByText('Saved the new reading order.')).toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('moves a document down the list the same way', async () => {
    const user = userEvent.setup();
    render(<DocumentsPanel initialView={VIEW} />);

    fetchMock.mockResolvedValueOnce(ok({ moved: 2 }));
    await user.click(screen.getByRole('button', { name: 'Move The Initiation down' }));

    expect(sent().body).toEqual({
      order: [
        { id: 'doc-plain', revision: 1 },
        { id: 'doc-ack', revision: 3 },
      ],
    });
    expect(await screen.findByText('Saved the new reading order.')).toBeInTheDocument();
  });

  it('reports a reorder refusal without claiming success', async () => {
    const user = userEvent.setup();
    render(<DocumentsPanel initialView={VIEW} />);

    fetchMock.mockResolvedValueOnce(refused(409, 'The order changed underneath you.'));
    await user.click(screen.getByRole('button', { name: 'Move The Mission up' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The order changed underneath you.');
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});

describe('what the list says of a draft', () => {
  it('marks a document being changed, says by whom, and opens each on its own page', () => {
    render(<DocumentsPanel initialView={VIEW} />);
    const row = screen.getByRole('link', { name: 'The Initiation' }).closest('li')!;
    expect(within(row).getByText('Draft')).toBeInTheDocument();
    expect(within(row).getByText(/by admin@example.com/)).toBeInTheDocument();

    const mission = screen.getByRole('link', { name: 'The Mission' });
    expect(mission).toHaveAttribute('href', '/admin/app/content/documents/doc-plain');
    expect(within(mission.closest('li')!).queryByText('Draft')).toBeNull();
  });

  it('is read again after an editor kept something, and only then', async () => {
    const { unmount } = render(<DocumentsPanel initialView={VIEW} />);
    await act(async () => {});
    expect(mockRefresh).not.toHaveBeenCalled();
    unmount();

    kept.changed = true;
    render(<DocumentsPanel initialView={VIEW} />);
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  });
});
