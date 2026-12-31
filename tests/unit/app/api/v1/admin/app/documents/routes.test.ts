/**
 * The document editor's routes and the services under them (f-page-editor
 * t-201), against the in-memory database: only the session, the audit logger
 * and the knowledge mirror are stubbed. What drafts share with pages is covered
 * in `../pages/routes.test.ts`; here is what a document adds.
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
const mirror = vi.hoisted(() => ({
  reconcileKnowledgeMirror: vi.fn(async () => ({ status: 'reconciled', failed: [] })),
}));

vi.mock('@/lib/db/client', () => ({
  prisma: new Proxy({}, { get: (_target, key) => db.current?.client[key as string] }),
}));
vi.mock('@/lib/auth/config', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));
vi.mock('@/lib/orchestration/audit/admin-audit-logger', () => audit);
vi.mock('@/lib/app/content/knowledge-mirror', () => mirror);

import { auth } from '@/lib/auth/config';
import { GET as read } from '@/app/api/v1/admin/app/documents/[id]/route';
import { DELETE as discard, PUT as save } from '@/app/api/v1/admin/app/documents/[id]/draft/route';
import { POST as publish } from '@/app/api/v1/admin/app/documents/[id]/publish/route';
import { GET as history } from '@/app/api/v1/admin/app/documents/[id]/history/route';
import { POST as restore } from '@/app/api/v1/admin/app/documents/[id]/restore/route';
import type { DocumentWords } from '@/lib/app/content/admin/document-draft';
import type {
  DocumentEditorView,
  DocumentVersionEntry,
} from '@/lib/app/content/admin/document-editor';
import {
  deleteDocument,
  exportDocumentsFile,
  applyDocumentsImport,
  getDocumentsAdminView,
  reorderDocuments,
  restoreDocumentRevision,
  updateDocument,
  updateDocumentCollection,
} from '@/lib/app/content/admin/documents';
import {
  getFoundationalDocument,
  seedFoundationalDocuments,
} from '@/lib/app/content/document-store';
import { buildFoundationalSeed } from '@/lib/app/content/seed-input/foundational-seed';

const MISSION = 'the_mission';

function req(method: string, path: string, body?: unknown): NextRequest {
  const request = new Request(`https://lelanea.com/api/v1/admin/app/documents${path}`, {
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
type Answer = { document: DocumentEditorView; mintedVersion?: string | null };

const get = async (id = MISSION) =>
  (await answer<Answer>(await read(req('GET', `/${id}`), of(id)))).data.document;
const refOf = (view: DocumentEditorView) =>
  view.draft && { id: view.draft.id, version: view.draft.version };

/** Save over whatever there is now, as an editor that has just read it. */
async function saveWords(words: Partial<DocumentWords>, id = MISSION) {
  const view = await get(id);
  return answer<Answer>(
    await save(
      req('PUT', `/${id}/draft`, {
        words: { ...view.published, ...words },
        draft: refOf(view),
        revisionRead: view.revision,
      }),
      of(id)
    )
  );
}
async function publishNow(id = MISSION, body: Record<string, unknown> = {}) {
  const view = await get(id);
  return answer<Answer>(
    await publish(
      req('POST', `/${id}/publish`, {
        draft: refOf(view) ?? { id: 'none', version: 1 },
        revisionRead: view.revision,
        ...body,
      }),
      of(id)
    )
  );
}
async function restoreNow(revision: number, id = MISSION) {
  const view = await get(id);
  return answer<Answer>(
    await restore(req('POST', `/${id}/restore`, { revision, draft: refOf(view) }), of(id))
  );
}
const paragraph = (text: string, section: string | null = null) => ({
  type: 'paragraph' as const,
  text,
  section,
});
/** The words with one paragraph added at the end, in the last block's section. */
async function withLine(id: string, text: string): Promise<Partial<DocumentWords>> {
  const { blocks } = (await get(id)).published;
  return { blocks: [...blocks, paragraph(text, blocks.at(-1)!.section)] };
}
async function change(model: string, where: object, data: object) {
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
  await seedFoundationalDocuments(
    buildFoundationalSeed(),
    db.current.client as unknown as PrismaClient
  );
  mirror.reconcileKnowledgeMirror.mockClear();
});

describe('the guard', () => {
  it.each([
    ['nobody', mockUnauthenticatedUser(), 401],
    ['a member', mockAuthenticatedUser('USER'), 403],
  ])('refuses %s on every route', async (_who, session, status) => {
    vi.mocked(auth.api.getSession).mockResolvedValue(session);
    const context = of(MISSION);
    const responses = await Promise.all([
      read(req('GET', '/x'), context),
      save(req('PUT', '/x/draft', {}), context),
      discard(req('DELETE', '/x/draft?draftId=d&draftVersion=1'), context),
      publish(req('POST', '/x/publish', {}), context),
      history(req('GET', '/x/history'), context),
      restore(req('POST', '/x/restore', {}), context),
    ]);
    expect(responses.map((response) => response.status)).toEqual(responses.map(() => status));
    expect(db.current!.rows('appContentDraft')).toEqual([]);
  });
});

describe('a document’s draft', () => {
  it('holds the words, tidied, and changes nothing anyone reads', async () => {
    const before = await getFoundationalDocument(MISSION);
    const { data } = await saveWords({
      blocks: [paragraph('Dear [First Name],\n\nCome in.', 'opening')],
    });

    expect(data.document.draft?.words.blocks).toEqual([
      paragraph('Dear {{first_name}},', 'opening'),
      paragraph('Come in.', 'opening'),
    ]);
    expect(await getFoundationalDocument(MISSION)).toEqual(before);
    expect(mirror.reconcileKnowledgeMirror).not.toHaveBeenCalled();
    expect(audit.logAdminAction).not.toHaveBeenCalled();
  });

  it('shows on the list of documents, with who changed it', async () => {
    db.current!.insert('user', { id: mockAdminUser().user.id, email: 'admin@example.com' });
    await saveWords({ title: 'Ours' });
    const { documents } = await getDocumentsAdminView();
    expect(documents.filter((document) => document.draft !== null)).toEqual([
      expect.objectContaining({
        id: MISSION,
        draft: expect.objectContaining({ editorEmail: 'admin@example.com' }),
      }),
    ]);
  });

  it('is refused when it was read before another save, or before a publish', async () => {
    const opened = await get();
    await saveWords({ title: 'Theirs' });
    const stale = () =>
      save(
        req('PUT', `/${MISSION}/draft`, {
          words: { ...opened.published, title: 'Mine' },
          draft: null,
          revisionRead: 1,
        }),
        of(MISSION)
      );
    expect((await answer(await stale())).error?.details?.reason).toBe('draft_moved');
    expect((await get()).draft?.words.title).toBe('Theirs');

    await publishNow();
    expect((await answer(await stale())).error?.details?.reason).toBe('revision_moved');
    expect((await get()).draft).toBeNull();
  });

  it('is gone once its words are typed back to what is published', async () => {
    const { published } = await get();
    await saveWords({ title: 'Ours' });
    expect(db.current!.rows('appContentDraft')).toHaveLength(1);
    const { data } = await saveWords({ title: published.title });
    expect(data.document.draft).toBeNull();
    expect(db.current!.rows('appContentDraft')).toEqual([]);
  });

  it('is discarded and audited, and only the one that was read', async () => {
    await saveWords({ title: 'Ours' });
    const draft = refOf(await get())!;
    const away = (query: string) =>
      discard(req('DELETE', `/${MISSION}/draft${query}`), of(MISSION));
    expect((await away('')).status).toBe(400);
    expect((await away(`?draftId=${draft.id}&draftVersion=9`)).status).toBe(409);

    const done = await answer<Answer>(await away(`?draftId=${draft.id}&draftVersion=1`));
    expect(done.data.document.draft).toBeNull();
    expect(audit.logAdminAction).toHaveBeenCalledTimes(1);
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'app_document.draft.discard',
        metadata: { draftVersion: 1, changedFields: ['title'] },
      })
    );
    expect((await away(`?draftId=${draft.id}&draftVersion=1`)).status).toBe(409);
  });

  it('reads a part it cannot understand as what is published', async () => {
    await saveWords({ title: 'Ours' });
    await change('appContentDraft', { itemSlug: MISSION }, { body: { title: 'Ours', blocks: 7 } });
    const { draft, published } = await get();
    expect(draft?.words).toEqual({ ...published, title: 'Ours' });
  });

  it('goes with its document, whether deleted or left out of an import', async () => {
    const file = await exportDocumentsFile();
    const addNote = async () => {
      const wider = structuredClone(file);
      wider.documents.push({
        id: 'a_note',
        title: 'A note',
        subtitle: null,
        category: 'about',
        surface: 'note',
        version: '1.0',
        blocks: [{ type: 'paragraph', text: 'Hers.', section: null }],
      });
      wider.collection.suggestedOrder.push('a_note');
      await applyDocumentsImport(wider, false, 'editor');
      await saveWords({ title: 'Draft of a note' }, 'a_note');
      expect(db.current!.rows('appContentDraft')).toHaveLength(1);
    };
    await addNote();
    await deleteDocument('a_note', 1, 'editor');
    expect(db.current!.rows('appContentDraft')).toEqual([]);

    await addNote();
    await applyDocumentsImport(file, true, 'editor');
    expect(db.current!.rows('appContentDraft')).toEqual([]);
  });
});

describe('a document that moved, and whose words did not', () => {
  /** Put it at the other end of the list, or give the collection another language. */
  const moves: [string, () => Promise<unknown>][] = [
    [
      'the list was put in another order',
      async () => {
        const { documents } = await getDocumentsAdminView();
        await reorderDocuments(
          documents.map(({ id, revision }) => ({ id, revision })).reverse(),
          'x'
        );
      },
    ],
    [
      'the collection changed language',
      async () => {
        const { collection } = await getDocumentsAdminView();
        const { title, version, updatedAt } = collection!;
        await updateDocumentCollection({ title, version, locale: 'en-GB' }, updatedAt, 'x');
      },
    ],
  ];
  const DOCUMENT = 'the_heart_behind_lelanea';
  const put = (words: DocumentWords, view: DocumentEditorView) =>
    save(
      req('PUT', `/${DOCUMENT}/draft`, {
        words,
        draft: refOf(view),
        revisionRead: view.revision,
      }),
      of(DOCUMENT)
    );
  const publishFrom = (view: DocumentEditorView, revisionRead: number) =>
    publish(
      req('POST', `/${DOCUMENT}/publish`, { draft: refOf(view), revisionRead }),
      of(DOCUMENT)
    );

  it.each(moves)('takes a save, warns of nothing and publishes: %s', async (_what, move) => {
    const opened = await get(DOCUMENT);
    await move();
    expect((await get(DOCUMENT)).revision).toBeGreaterThan(opened.revision);

    const saved = await answer<Answer>(await put({ ...opened.published, title: 'Mine' }, opened));
    expect(saved.data.document.draft).toMatchObject({ behind: false, words: { title: 'Mine' } });

    const view = await get(DOCUMENT);
    expect(view.draft?.behind).toBe(false);
    // Reviewed before it moved: what was reviewed is still what is there.
    const published = await answer<Answer>(await publishFrom(view, opened.revision));
    expect(published.data.document).toMatchObject({ published: { title: 'Mine' }, draft: null });
  });

  it('still refuses once its words have changed, wherever it was moved to', async () => {
    const opened = await get(DOCUMENT);
    await saveWords({ title: 'Mine' }, DOCUMENT);
    await updateDocument(
      DOCUMENT,
      {
        ...opened.published,
        subtitle: 'Theirs',
        renderStyle: null,
        renderNote: null,
        version: opened.version,
      },
      { revisionRead: opened.revision, askAgain: false, editorId: 'x' }
    );
    await moves[0][1]();

    const view = await get(DOCUMENT);
    expect(view.draft?.behind).toBe(true);
    const refused = await answer(await publishFrom(view, opened.revision));
    expect(refused.error?.details?.reason).toBe('revision_moved');

    await discard(
      req('DELETE', `/x/draft?draftId=${view.draft!.id}&draftVersion=${view.draft!.version}`),
      of(DOCUMENT)
    );
    const late = await answer(await put({ ...opened.published, title: 'Late' }, opened));
    expect(late.error?.details?.reason).toBe('revision_moved');
    expect((await get(DOCUMENT)).draft).toBeNull();
  });

  it('takes a revision missing from the history for a change', async () => {
    const opened = await get(DOCUMENT);
    await change('appFoundationalDocument', { slug: DOCUMENT }, { revision: 2 });
    const refused = await answer(await put({ ...opened.published, title: 'Mine' }, opened));
    expect(refused.error?.details?.reason).toBe('revision_moved');
  });
});

describe('the reader’s name, stored as text', () => {
  it('is put right by publishing the document as it opens, and by any other save', async () => {
    const { published } = await get();
    const wrong = published.blocks.map((block, index) =>
      index === 0 ? paragraph('Dear [first name], welcome.', block.section) : block
    );
    await change('appFoundationalDocument', { slug: MISSION }, { blocks: wrong });

    const { data } = await saveWords({});
    expect(data.document.draft?.words.blocks[0]).toMatchObject({
      text: 'Dear {{first_name}}, welcome.',
    });
    await publishNow();
    expect((await getFoundationalDocument(MISSION))?.blocks[0]).toMatchObject({
      text: 'Dear {{first_name}}, welcome.',
    });
    expect((await getFoundationalDocument(MISSION))?.placeholders).toContain('{{first_name}}');
  });
});

describe('publishing a document', () => {
  it('makes the draft what everyone reads, works out its values, and is audited', async () => {
    await saveWords({
      subtitle: '',
      renderStyle: 'cadence',
      blocks: [paragraph('From [Month Day, Year], {{first_name}}.')],
    });
    const { status, data } = await publishNow();

    expect(status).toBe(200);
    expect(data.document).toMatchObject({ revision: 2, draft: null });
    expect(data.mintedVersion).toBeNull();
    expect(await getFoundationalDocument(MISSION)).toMatchObject({
      subtitle: null,
      renderStyle: 'cadence',
      placeholders: ['[Month Day, Year]', '{{first_name}}'],
      version: '1.1',
    });
    expect(mirror.reconcileKnowledgeMirror).toHaveBeenCalled();
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'app_document.publish',
        entityId: `app_document:${MISSION}`,
        metadata: { revision: 2, mintedVersion: null, askAgain: false },
      })
    );
  });

  it('refuses words that cannot be shown, saying why, and publishes nothing', async () => {
    const { published } = await get('disclaimer');
    await saveWords(
      { title: '', blocks: published.blocks.filter((block) => block.section !== 'crisis') },
      'disclaimer'
    );
    const refused = await publishNow('disclaimer', { askAgain: true });
    expect(refused.status).toBe(409);
    expect(refused.error?.message).toMatch(/title cannot be empty.*"crisis" is gone/);
    expect((await get('disclaimer')).revision).toBe(1);
    expect(audit.logAdminAction).not.toHaveBeenCalled();
  });

  it('refuses when the draft or the published words moved since the review', async () => {
    expect((await publishNow()).error?.details?.reason).toBe('draft_moved');
    await saveWords({ title: 'Ours' });
    const reviewed = refOf(await get());
    await saveWords({ title: 'Ours, again' });
    expect((await publishNow(MISSION, { draft: reviewed })).error?.details?.reason).toBe(
      'draft_moved'
    );
    await change('appFoundationalDocument', { slug: MISSION }, { revision: 2 });
    expect((await get()).draft?.behind).toBe(true);
    expect((await publishNow(MISSION, { revisionRead: 1 })).error?.details?.reason).toBe(
      'revision_moved'
    );
  });

  it('refuses a draft that has come to say what is published', async () => {
    await saveWords({ title: 'Ours' });
    await change('appFoundationalDocument', { slug: MISSION }, { title: 'Ours' });
    expect((await publishNow()).error?.details?.reason).toBe('nothing_to_publish');
  });
});

describe('publishing a document people agree to', () => {
  it('waits for the confirmation when its words changed, then gets the next version', async () => {
    await saveWords(await withLine('disclaimer', 'One more thing.'), 'disclaimer');
    expect((await get('disclaimer')).nextVersion).toBe('1.2');

    for (const body of [{}, { askAgain: false }]) {
      const refused = await publishNow('disclaimer', body);
      expect(refused.status).toBe(409);
      expect(refused.error).toMatchObject({
        message: expect.stringMatching(/asked to agree to .* again\. Tick the box/),
        details: { reason: 'agreement_not_confirmed' },
      });
    }
    expect((await get('disclaimer')).revision).toBe(1);
    expect((await get('disclaimer')).draft).not.toBeNull();

    const done = await publishNow('disclaimer', { askAgain: true });
    expect(done.data).toMatchObject({ mintedVersion: '1.2', document: { version: '1.2' } });
  });

  it('needs none, and keeps its version, when only a setting changed', async () => {
    await saveWords({ surface: 'legal_page' }, 'terms_of_use');
    const done = await publishNow('terms_of_use');
    expect(done.data).toMatchObject({ mintedVersion: null, document: { version: '1.1' } });
  });

  it('is held to the same by the routes that write without a draft', async () => {
    const row = (await getDocumentsAdminView()).documents.find(({ id }) => id === 'disclaimer')!;
    const edit = {
      title: 'Disclaimer, reworded',
      subtitle: row.subtitle,
      category: row.category,
      surface: row.surface,
      renderStyle: row.renderStyle,
      renderNote: row.renderNote,
      version: row.version,
      blocks: [...row.blocks],
    };
    const by = { revisionRead: 1, askAgain: false, editorId: 'editor' };
    const unconfirmed = { details: { reason: 'agreement_not_confirmed' } };
    await expect(updateDocument('disclaimer', edit, by)).rejects.toMatchObject(unconfirmed);
    await updateDocument('disclaimer', edit, { ...by, askAgain: true });
    await expect(
      restoreDocumentRevision('disclaimer', 1, { ...by, revisionRead: 2 })
    ).rejects.toMatchObject(unconfirmed);
  });

  it('takes a typed version, but never one people may already have agreed to', async () => {
    await saveWords({ version: '2027' }, 'disclaimer');
    expect((await publishNow('disclaimer')).error?.details?.reason).toBe('agreement_not_confirmed');
    const typed = await publishNow('disclaimer', { askAgain: true });
    expect(typed.data).toMatchObject({ mintedVersion: null, document: { version: '2027' } });

    await saveWords({ version: '1.1' }, 'disclaimer');
    const reused = await publishNow('disclaimer', { askAgain: true });
    expect(reused.error?.details?.reason).toBe('version_used');
  });

  it('skips a version the document has had before', async () => {
    await saveWords({ version: '1.3' }, 'disclaimer');
    await publishNow('disclaimer', { askAgain: true });
    await saveWords({ version: '1.2' }, 'disclaimer');
    await publishNow('disclaimer', { askAgain: true });
    expect((await get('disclaimer')).nextVersion).toBe('1.4');
  });
});

describe('versions of a document', () => {
  it('are listed whole, and one restored goes to the draft without its old label', async () => {
    const original = (await get('disclaimer')).published;
    await saveWords({ title: 'Reworded' }, 'disclaimer');
    await publishNow('disclaimer', { askAgain: true });

    const { data } = await answer<{ versions: DocumentVersionEntry[] }>(
      await history(req('GET', '/disclaimer/history'), of('disclaimer'))
    );
    expect(data.versions.map(({ revision, version }) => [revision, version])).toEqual([
      [2, '1.2'],
      [1, '1.1'],
    ]);
    expect(data.versions[1].snapshot).toEqual(original);

    const restored = await restoreNow(1, 'disclaimer');
    expect(restored.data.document.draft?.words).toMatchObject({
      title: original.title,
      version: '',
    });
    expect((await get('disclaimer')).published.title).toBe('Reworded');
    expect(audit.logAdminAction).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: 'app_document.restore' })
    );
    const back = await publishNow('disclaimer', { askAgain: true });
    expect(back.data).toMatchObject({
      mintedVersion: '1.3',
      document: { published: { title: original.title } },
    });
  });

  it('refuses to restore what is published already, and leaves the draft alone', async () => {
    // Differs from what is published only by what tidying does.
    const { blocks } = (await get()).published;
    const [first, ...rest] = blocks;
    if (first.type !== 'paragraph' || rest[0].type !== 'paragraph') throw new Error('paragraphs');
    const joined = [{ ...first, text: `${first.text}\n\n${rest[0].text}` }, ...rest.slice(1)];
    await change('appFoundationalDocumentRevision', { documentSlug: MISSION }, { blocks: joined });
    expect((await restoreNow(1)).error).toMatchObject({
      message: expect.stringMatching(/says the same as what is published now/),
      details: { reason: 'nothing_to_restore' },
    });

    await saveWords({ title: 'Ours' });
    const { draft } = await get();
    expect((await restoreNow(1)).status).toBe(409);
    expect((await get()).draft).toEqual(draft);
    expect(audit.logAdminAction).not.toHaveBeenCalled();
  });

  it('answers 404 for a version, and a document, there never was', async () => {
    expect((await restoreNow(9)).status).toBe(404);
    expect((await read(req('GET', '/nope'), of('nope'))).status).toBe(404);
    expect((await history(req('GET', '/nope/history'), of('nope'))).status).toBe(404);
  });
});

describe('what the editor is told', () => {
  it('is where the document is shown and which sections are locked', async () => {
    const view = await get('disclaimer');
    expect(view.shownIn.map((place) => place.href)).toEqual([
      null,
      '/app/begin',
      '/disclaimer',
      '/data',
    ]);
    expect(view.lockedSections.map((entry) => entry.section)).toContain('crisis');
    expect(view.requiresAcknowledgement).toBe(true);
    expect((await get()).nextVersion).toBeNull();
  });
});
