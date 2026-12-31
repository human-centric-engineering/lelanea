// @vitest-environment happy-dom

/**
 * The content bundle's two dialogs (f-content-seeds t-197): what the export
 * asks for, what the import offers from the file it reads, what it sends, and
 * that a changed choice always drops the preview on screen.
 *
 * `fetch` is mocked at the boundary, as `parts.test.tsx` does.
 *
 * @see components/app/admin/content/bundle-panel.tsx
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ContentBundlePanel } from '@/components/app/admin/content/bundle-panel';
import {
  CONTENT_BUNDLE_IMPORT_ENDPOINT,
  CONTENT_BUNDLE_IMPORT_PREVIEW_ENDPOINT,
} from '@/lib/app/content/admin/endpoint';
import type { ContentBundle, ContentBundlePlan } from '@/lib/app/content/bundle/format';

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function ok(data: unknown) {
  return new Response(JSON.stringify({ success: true, data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function refused(status: number, message: string, details?: unknown) {
  return new Response(
    JSON.stringify({ success: false, error: { code: 'CONFLICT', message, details } }),
    { status, headers: { 'content-type': 'application/json' } }
  );
}

function sent(index = 0) {
  const call = fetchMock.mock.calls[index] as [string, RequestInit & { body?: string }];
  return {
    url: call[0],
    body: call[1]?.body === undefined ? undefined : (JSON.parse(call[1].body) as unknown),
  };
}

const BUNDLE: ContentBundle = {
  format: 'lelanea-content-bundle',
  formatVersion: 1,
  exportedAt: '2026-12-17T12:00:00.000Z',
  versions: { app: '0.4.0', daybreak: '0.11.0' },
  includesHistory: false,
  sections: { documents: { file: { d: 1 } }, journey: { file: { j: 1 } } },
  skipped: [{ section: 'dataSlots', reason: 'nothing' }],
};

function sectionPlan(writes: boolean): ContentBundlePlan['sections'][number]['plan'] {
  return {
    collection: 'journey',
    refusals: [],
    writesNothing: !writes,
    sections: [
      {
        entity: 'module',
        label: 'Modules',
        creates: [],
        updates: writes ? [{ key: 'module_01', changedFields: ['title'] }] : [],
        removals: [],
        removalKind: 'delete',
        unchanged: [],
        skippedRetired: [],
      },
    ],
  };
}

const CHANGE_PLAN: ContentBundlePlan = {
  source: { exportedAt: BUNDLE.exportedAt, versions: BUNDLE.versions, includesHistory: false },
  sections: [
    { section: 'documents', label: 'Documents', plan: sectionPlan(false), notices: [] },
    { section: 'journey', label: 'Journey', plan: sectionPlan(true), notices: [] },
  ],
  refusals: [],
  notices: [
    '"Terms of use" gets a new version (2.0), so everyone will be asked to agree to it again.',
  ],
  writesNothing: false,
};

async function openImport(user: ReturnType<typeof userEvent.setup>, bundle: unknown = BUNDLE) {
  await user.click(screen.getByRole('button', { name: 'Import content' }));
  await user.upload(
    screen.getByLabelText('Choose a content bundle to import'),
    new File([typeof bundle === 'string' ? bundle : JSON.stringify(bundle)], 'bundle.json', {
      type: 'application/json',
    })
  );
}

describe('export', () => {
  it('asks for every section without history by default, and for what is ticked', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await user.click(screen.getByRole('button', { name: 'Export content' }));
    const dialog = within(screen.getByRole('dialog'));

    expect(dialog.getByRole('checkbox', { name: 'Documents' })).toBeChecked();
    expect(dialog.getByRole('checkbox', { name: 'Include version history' })).not.toBeChecked();

    fetchMock.mockResolvedValueOnce(
      new Response('{}', { headers: { 'Content-Disposition': 'attachment; filename="b.json"' } })
    );
    await user.click(dialog.getByRole('button', { name: 'Download' }));
    const all = new URL(sent(0).url, 'https://x');
    expect(all.searchParams.get('sections')?.split(',')).toEqual([
      'dataSlots',
      'documents',
      'pages',
      'journey',
      'questions',
      'resources',
      'voiceOverlays',
      'goldenSet',
      'crisisResources',
    ]);
    expect(all.searchParams.get('history')).toBe('false');

    for (const name of [
      'Data-slot taxonomy',
      'Pages, App screens and emails',
      'Discovery questions',
      'Resources',
      'Voice overlays',
      'Golden set',
      'Crisis resources',
    ]) {
      await user.click(dialog.getByRole('checkbox', { name }));
    }
    await user.click(dialog.getByRole('checkbox', { name: 'Include version history' }));
    fetchMock.mockResolvedValueOnce(new Response('{}'));
    await user.click(dialog.getByRole('button', { name: 'Download' }));
    const some = new URL(sent(1).url, 'https://x');
    expect(some.searchParams.get('sections')).toBe('documents,journey');
    expect(some.searchParams.get('history')).toBe('true');
  });

  it('cannot download nothing, and shows a refused export', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await user.click(screen.getByRole('button', { name: 'Export content' }));
    const dialog = within(screen.getByRole('dialog'));
    for (const box of dialog.getAllByRole('checkbox').slice(0, -1)) await user.click(box);
    expect(dialog.getByRole('button', { name: 'Download' })).toBeDisabled();

    await user.click(dialog.getByRole('checkbox', { name: 'Documents' }));
    fetchMock.mockResolvedValueOnce(
      refused(409, 'The stored documents cannot be written as a file.')
    );
    await user.click(dialog.getByRole('button', { name: 'Download' }));
    expect(
      await dialog.findByText('The stored documents cannot be written as a file.')
    ).toBeInTheDocument();
  });
});

describe('import', () => {
  it('offers only the sections the file holds, and says what it left out', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user);
    const dialog = within(screen.getByRole('dialog'));

    expect(dialog.getByRole('checkbox', { name: 'Documents' })).toBeChecked();
    expect(dialog.getByRole('checkbox', { name: 'Journey' })).toBeChecked();
    expect(dialog.queryByRole('checkbox', { name: 'Resources' })).toBeNull();
    expect(
      dialog.getByText(/Left out because nothing was stored: Data-slot taxonomy/)
    ).toBeVisible();
  });

  it('refuses a file that is not a bundle before sending anything', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user, { documents: [] });

    expect(await screen.findByText(/That is not a content bundle/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview import' })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('previews, shows notices and sections, then applies what was previewed', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user);
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Apply import' })).toBeDisabled();

    fetchMock.mockResolvedValueOnce(ok({ plan: CHANGE_PLAN }));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    expect(sent(0)).toEqual({
      url: CONTENT_BUNDLE_IMPORT_PREVIEW_ENDPOINT,
      body: { bundle: BUNDLE, sections: ['documents', 'journey'], removeAbsent: false },
    });
    expect(await dialog.findByText(/everyone will be asked to agree to it again/)).toBeVisible();
    expect(dialog.getByRole('heading', { name: 'Journey' })).toBeVisible();

    fetchMock.mockResolvedValueOnce(ok({ plan: { ...CHANGE_PLAN, afterFailures: [] } }));
    await user.click(dialog.getByRole('button', { name: 'Apply import' }));
    expect(sent(1).url).toBe(CONTENT_BUNDLE_IMPORT_ENDPOINT);
    expect(sent(1).body).toEqual(sent(0).body);
    expect(await dialog.findByText(/Imported\./)).toBeVisible();
  });

  it('drops the preview when a section or the removal box changes, and sends the change', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user);
    const dialog = within(screen.getByRole('dialog'));

    fetchMock.mockResolvedValueOnce(ok({ plan: CHANGE_PLAN }));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    expect(await dialog.findByRole('heading', { name: 'Journey' })).toBeVisible();

    await user.click(dialog.getByRole('checkbox', { name: 'Documents' }));
    expect(dialog.queryByRole('heading', { name: 'Journey' })).toBeNull();
    expect(dialog.getByRole('button', { name: 'Apply import' })).toBeDisabled();

    await user.click(
      dialog.getByRole('checkbox', { name: 'Also remove what the file leaves out' })
    );
    fetchMock.mockResolvedValueOnce(ok({ plan: CHANGE_PLAN }));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    expect(sent(1).body).toEqual({ bundle: BUNDLE, sections: ['journey'], removeAbsent: true });
  });

  it('cannot apply a refused plan, and says why', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user);
    const dialog = within(screen.getByRole('dialog'));

    fetchMock.mockResolvedValueOnce(
      ok({ plan: { ...CHANGE_PLAN, refusals: ['Documents: "the_mission" is missing.'] } })
    );
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));

    expect(await dialog.findByText(/cannot be applied until every section/)).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Apply import' })).toBeDisabled();
  });

  it('shows after-commit work that failed, and a refused apply', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user);
    const dialog = within(screen.getByRole('dialog'));

    fetchMock.mockResolvedValueOnce(ok({ plan: CHANGE_PLAN }));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    await dialog.findByRole('heading', { name: 'Journey' });
    fetchMock.mockResolvedValueOnce(
      refused(409, 'This content bundle file cannot be applied.', {
        refusals: ['Documents: moved since the preview.'],
      })
    );
    await user.click(dialog.getByRole('button', { name: 'Apply import' }));
    expect(await dialog.findByText('Documents: moved since the preview.')).toBeVisible();

    fetchMock.mockResolvedValueOnce(ok({ plan: CHANGE_PLAN }));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    await dialog.findByRole('heading', { name: 'Journey' });
    fetchMock.mockResolvedValueOnce(
      ok({
        plan: {
          ...CHANGE_PLAN,
          afterFailures: ['Journey imported, but the work that follows it did not finish.'],
        },
      })
    );
    await user.click(dialog.getByRole('button', { name: 'Apply import' }));
    expect(await dialog.findByText(/the work that follows it did not finish/)).toBeVisible();
  });

  it('says when the file is not JSON, and when nothing would change', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user, '{not json');
    expect(await screen.findByText(/That is not valid JSON/)).toBeInTheDocument();

    await user.upload(
      screen.getByLabelText('Choose a content bundle to import'),
      new File([JSON.stringify({ ...BUNDLE, includesHistory: true, skipped: [] })], 'b.json')
    );
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/with version history \(kept as a record only\)/)).toBeVisible();

    const same = { ...CHANGE_PLAN, notices: [], writesNothing: true };
    fetchMock.mockResolvedValueOnce(ok({ plan: same }));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    expect(await dialog.findByText(/Applying would change nothing/)).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Apply import' })).toBeDisabled();
  });

  it('shows a refused preview, and says when an apply wrote nothing', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user);
    const dialog = within(screen.getByRole('dialog'));

    fetchMock.mockResolvedValueOnce(refused(400, 'That is not a resources file'));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    expect(await dialog.findByText('That is not a resources file')).toBeVisible();

    fetchMock.mockResolvedValueOnce(ok({ plan: CHANGE_PLAN }));
    await user.click(dialog.getByRole('button', { name: 'Preview import' }));
    await dialog.findByRole('heading', { name: 'Journey' });
    fetchMock.mockResolvedValueOnce(ok({ plan: { ...CHANGE_PLAN, writesNothing: true } }));
    await user.click(dialog.getByRole('button', { name: 'Apply import' }));
    expect(await dialog.findByText(/matched what is stored/)).toBeVisible();
  });

  it('forgets the file when closed, and opens empty again', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await openImport(user);
    expect(screen.getByRole('checkbox', { name: 'Journey' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Import content' }));
    expect(screen.queryByRole('checkbox', { name: 'Journey' })).toBeNull();
  });
});

describe('closing the export dialog', () => {
  it('clears what it last said', async () => {
    const user = userEvent.setup();
    render(<ContentBundlePanel />);
    await user.click(screen.getByRole('button', { name: 'Export content' }));
    fetchMock.mockResolvedValueOnce(refused(409, 'Nothing could be exported.'));
    await user.click(screen.getByRole('button', { name: 'Download' }));
    expect(await screen.findByText('Nothing could be exported.')).toBeVisible();

    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Export content' }));
    expect(screen.queryByText('Nothing could be exported.')).toBeNull();
  });
});
