// @vitest-environment happy-dom

/**
 * A document's own editing screen (f-page-editor t-201): words first, kept as a
 * draft, with the box that stands before changed words people have agreed to.
 * `fetch` is mocked at the boundary. What the draft hook does with refusals and
 * leaving is covered with the page editor, which shares it.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocumentEditor } from '@/components/app/admin/documents/document-editor';
import { tidyDocumentWords, type DocumentWords } from '@/lib/app/content/admin/document-draft';
import type {
  DocumentEditorView,
  DocumentVersionEntry,
} from '@/lib/app/content/admin/document-editor';
import { documentPlaces } from '@/lib/app/content/admin/readers';

const paragraph = (text: string, section: string | null = null) => ({
  type: 'paragraph' as const,
  text,
  section,
});
const WORDS: DocumentWords = {
  title: 'Terms of Use',
  subtitle: '',
  category: 'legal',
  surface: 'terms',
  renderStyle: '',
  renderNote: '',
  version: '',
  blocks: [paragraph('Last updated: [Month Day, Year]'), paragraph('Be kind, {{first_name}}.')],
};

const view = (
  draft: Partial<DocumentWords> | null = null,
  more: Partial<DocumentEditorView> = {}
): DocumentEditorView => ({
  id: 'terms_of_use',
  revision: 3,
  published: WORDS,
  draft: draft && {
    id: 'draft-1',
    version: 1,
    words: { ...WORDS, ...draft },
    updatedAt: new Date('2026-12-30T10:00:00Z'),
    editorEmail: 'admin@example.com',
    behind: false,
  },
  version: '1.1',
  requiresAcknowledgement: true,
  nextVersion: '1.2',
  shownIn: documentPlaces('terms_of_use'),
  lockedSections: [],
  ...more,
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const ok = (data: unknown) => json(200, { success: true, data });

let fetchMock: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
const calls = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    method: init.method,
    url,
    body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
  }));
const API = '/api/v1/admin/app/documents/terms_of_use';
const DRAFT = { id: 'draft-1', version: 1 };

function open(initial = view()) {
  const user = userEvent.setup();
  render(<DocumentEditor initialView={initial} />);
  return user;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const review = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(button('Review and publish'));
  return within(await screen.findByRole('dialog', { name: /Review your changes/ }));
};

beforeEach(() => {
  fetchMock = vi.fn();
  // The read made on opening changes nothing. Each test's own requests are not it.
  let opened = false;
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (opened || init.method !== 'GET') return fetchMock(url, init);
    opened = true;
    return Promise.resolve(json(500, {}));
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('DocumentEditor', () => {
  it('shows the words first, as typed, with the settings folded away', () => {
    open();
    expect(screen.getByLabelText('Title')).toHaveValue('Terms of Use');
    expect(screen.getByLabelText('Block 2 text')).toHaveValue('Be kind, [First Name].');
    expect(screen.getByText('Settings').closest('details')).not.toHaveAttribute('open');
    expect(button('Review and publish')).toBeDisabled();
  });

  it('says where it is shown, linking to each page that can be opened', () => {
    open();
    const shown = within(screen.getByRole('region', { name: 'Shown in' }));
    expect(shown.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/app/begin',
      '/terms',
    ]);
    expect(shown.getByText('No App screen shows it yet.')).toBeInTheDocument();
    expect(shown.getByText('No email shows it.')).toBeInTheDocument();
  });

  it('names a place that cannot be opened, without a link', () => {
    open(view(null, { shownIn: documentPlaces('the_mission') }));
    const shown = within(screen.getByRole('region', { name: 'Shown in' }));
    expect(shown.getByText(/^The Heart Behind Lelanea, the second screen/).closest('a')).toBeNull();
    expect(shown.getByText(/Its own title is not shown there/)).toBeInTheDocument();
  });

  it('works out the values to fill in from the words, whole, and offers no box for them', async () => {
    const user = open();
    const values = within(screen.getByRole('region', { name: 'Values to fill in' }));
    expect(values.getByText('[Month Day, Year]')).toBeInTheDocument();
    expect(values.getByText(/becomes the reader’s name/)).toBeInTheDocument();
    expect(values.queryByRole('textbox')).toBeNull();

    await user.clear(screen.getByLabelText('Block 1 text'));
    await user.clear(screen.getByLabelText('Block 2 text'));
    expect(values.getByText('None.')).toBeInTheDocument();
  });

  it('keeps what is typed as a draft, the settings with it', async () => {
    fetchMock.mockImplementation((_url, init) => {
      const { words } = JSON.parse(init.body as string) as { words: DocumentWords };
      const kept = tidyDocumentWords(words, { published: WORDS, version: '1.1' });
      return Promise.resolve(ok({ document: view(kept) }));
    });
    const user = open();
    await user.type(screen.getByLabelText('Subtitle'), 'Plainly');
    await user.click(screen.getByText('Settings'));
    await user.type(screen.getByLabelText('Layout'), 'cadence');
    await user.type(screen.getByLabelText('Layout note'), 'Airy');
    await user.type(screen.getByLabelText('Name for the App'), '_page');
    await user.click(screen.getByRole('combobox', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: 'About' }));
    await screen.findByText('Draft saved. Not published yet.', undefined, { timeout: 9000 });

    expect(calls().at(-1)).toMatchObject({
      method: 'PUT',
      url: `${API}/draft`,
      body: {
        revisionRead: 3,
        words: {
          subtitle: 'Plainly',
          renderStyle: 'cadence',
          renderNote: 'Airy',
          surface: 'terms_page',
          category: 'about',
          version: '',
        },
      },
    });
  }, 15000);

  it('sends nothing for a version typed as it already is', async () => {
    const user = open();
    await user.type(screen.getByLabelText('Version label'), '1.1');
    await user.click(button('Review and publish'));
    await waitFor(() => expect(button('Review and publish')).toBeDisabled());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('will not publish changed words people agreed to until the box is ticked', async () => {
    const user = open(view({ blocks: [paragraph('Be kinder.')] }));
    const dialog = await review(user);
    expect(dialog.getByText(/makes it version 1\.2/)).toBeInTheDocument();
    const publish = dialog.getByRole('button', { name: 'Publish' });
    expect(publish).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(dialog.getByRole('checkbox', { name: /asked to agree again/ }));
    fetchMock.mockResolvedValueOnce(
      ok({ document: view(null, { revision: 4, version: '1.2', nextVersion: '1.3' }) })
    );
    await user.click(publish);

    expect(await screen.findByText(/Published as version 1\.2/)).toBeInTheDocument();
    expect(calls()).toEqual([
      {
        method: 'POST',
        url: `${API}/publish`,
        body: { draft: DRAFT, revisionRead: 3, askAgain: true },
      },
    ]);
    // The button that opened it is disabled now, so the keyboard goes next to it.
    await waitFor(() => expect(button('Versions')).toHaveFocus());
  });

  it.each([
    ['a setting changed', { surface: 'elsewhere' }, {}],
    [
      'nobody agrees to it',
      { title: 'New' },
      { requiresAcknowledgement: false, nextVersion: null },
    ],
  ])('asks for no tick when %s', async (_what, draft, more) => {
    const user = open(view(draft, more));
    const dialog = await review(user);
    expect(dialog.queryByRole('checkbox')).toBeNull();
    fetchMock.mockResolvedValueOnce(ok({ document: view(null, { revision: 4 }) }));
    await user.click(dialog.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Published. This is what everyone sees now.')).toBeVisible();
    expect(calls()[0].body).toEqual({ draft: DRAFT, revisionRead: 3 });
  });

  it('says why words cannot be published, and shows the server’s refusal of ones that can', async () => {
    const user = open(view({ title: '' }));
    let dialog = await review(user);
    expect(dialog.getByText('A title cannot be empty.')).toBeInTheDocument();
    expect(dialog.queryByRole('checkbox')).toBeNull();
    expect(dialog.getByRole('button', { name: 'Publish' })).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: 'Keep editing' }));

    fetchMock.mockImplementation((_url, init) =>
      Promise.resolve(
        init.method === 'PUT'
          ? ok({ document: view({ title: 'Terms' }) })
          : json(409, { success: false, error: { code: 'CONFLICT', message: 'Moved on.' } })
      )
    );
    await user.type(screen.getByLabelText('Title'), 'Terms');
    dialog = await review(user);
    await user.click(dialog.getByRole('checkbox'));
    await user.click(dialog.getByRole('button', { name: 'Publish' }));
    expect(await dialog.findByText('Moved on.')).toBeInTheDocument();
  });

  it('compares and restores a version into the draft, showing the label it had', async () => {
    const entry = (revision: number, version: string, title: string): DocumentVersionEntry => ({
      revision,
      version,
      origin: 'admin',
      editorEmail: 'admin@example.com',
      editorId: 'admin',
      changedAt: new Date('2026-12-01T10:00:00Z'),
      changedFields: ['title', 'position'],
      snapshot: { ...WORDS, title },
    });
    fetchMock.mockResolvedValueOnce(
      ok({ versions: [entry(3, '1.1', WORDS.title), entry(2, '1.0', 'Old terms')] })
    );
    const user = open();
    await user.click(button('Versions'));
    const dialog = within(await screen.findByRole('dialog', { name: /Versions of/ }));
    expect(await dialog.findByText('Labelled 1.0')).toBeInTheDocument();
    expect(dialog.getAllByText('Changed: Title, Place in the list')).toHaveLength(2);

    await user.click(dialog.getByRole('button', { name: 'Compare with now' }));
    expect(dialog.getByRole('term')).toHaveTextContent('Title');

    fetchMock.mockResolvedValueOnce(ok({ document: view({ title: 'Old terms' }) }));
    await user.click(dialog.getByRole('button', { name: 'Restore to draft' }));
    expect(await screen.findByText(/Version 2 is in your draft/)).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Old terms');
    expect(calls().at(-1)).toEqual({
      method: 'POST',
      url: `${API}/restore`,
      body: { revision: 2, draft: null },
    });
  });

  it('offers no restore of a version that would come back as what is published', async () => {
    const entry = (revision: number, blocks: DocumentWords['blocks']): DocumentVersionEntry => ({
      revision,
      version: '1.0',
      origin: 'admin',
      editorId: 'admin',
      editorEmail: 'admin@example.com',
      changedAt: new Date('2026-12-01T10:00:00Z'),
      changedFields: ['blocks'],
      snapshot: { ...WORDS, blocks },
    });
    const joined = [paragraph('Last updated: [Month Day, Year]\n\nBe kind, [First Name].')];
    fetchMock.mockResolvedValueOnce(
      ok({ versions: [entry(3, WORDS.blocks), entry(2, joined), entry(1, [paragraph('Old.')])] })
    );
    const user = open();
    await user.click(button('Versions'));
    const dialog = within(await screen.findByRole('dialog', { name: /Versions of/ }));
    expect(await dialog.findByText(/Says the same as what is published now/)).toBeInTheDocument();
    expect(dialog.getAllByRole('button', { name: 'Restore to draft' })).toHaveLength(1);
  });

  it('opens ready to publish when a stored name is written as text', async () => {
    const wrong = { ...WORDS, blocks: [paragraph('Dear [first name].')] };
    const user = open(view(null, { published: wrong }));
    expect(screen.getByText(/Publishing corrects how some of it is stored/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Discard draft' })).toBeNull();

    fetchMock.mockResolvedValueOnce(
      ok({
        document: view({ blocks: [paragraph('Dear {{first_name}}.')] }, { published: wrong }),
      })
    );
    const dialog = await review(user);
    expect(dialog.getByRole('checkbox')).toBeInTheDocument();
  });

  it('starts no draft when only the versions of such a document are opened', async () => {
    fetchMock.mockResolvedValue(ok({ versions: [] }));
    const user = open(view(null, { published: { ...WORDS, blocks: [paragraph('[first name]')] } }));
    await user.click(button('Versions'));
    await screen.findByRole('dialog');
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT')).toEqual([]);
  });

  it('puts the published words back when the draft is discarded', async () => {
    const user = open(view({ title: 'Mine' }));
    await user.click(button('Discard draft'));
    fetchMock.mockResolvedValueOnce(ok({ document: view() }));
    const dialog = within(await screen.findByRole('dialog', { name: /Discard the draft/ }));
    await user.click(dialog.getByRole('button', { name: 'Discard draft' }));
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue('Terms of Use'));
  });

  it('closes the discard dialog on Escape, but not while its request runs', async () => {
    const user = open(view({ title: 'Mine' }));
    await user.click(button('Discard draft'));
    await screen.findByRole('dialog', { name: /Discard the draft/ });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fetchMock).not.toHaveBeenCalled();

    let answer!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await user.click(button('Discard draft'));
    const dialog = within(await screen.findByRole('dialog', { name: /Discard the draft/ }));
    await user.click(dialog.getByRole('button', { name: 'Discard draft' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Keep the draft' })).toBeDisabled();

    answer(ok({ document: view() }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('explains sections, and names the ones that must stay', async () => {
    const user = open(
      view(null, {
        lockedSections: [
          { document: 'terms_of_use', section: 'purpose', readers: ['the data page (/data)'] },
        ],
      })
    );
    expect(screen.getByText(/purpose \(the data page \(\/data\)\)/)).toBeInTheDocument();
    await user.click(button('About sections'));
    expect(await screen.findByText(/named run of blocks/)).toBeInTheDocument();
  });
});
