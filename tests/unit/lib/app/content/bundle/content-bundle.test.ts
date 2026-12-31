/**
 * The content bundle (f-content-seeds t-197): every admin content section as
 * one export and one import.
 *
 * The REAL section services and the REAL bundle service against one in-memory
 * database (`content-db-fake.ts`), seeded as the seeds seed it, so "a section
 * of the bundle is that section's own export" and "a fresh bundle re-imports
 * with no writes" are tested on her actual content, not an empty file.
 *
 * The after-commit work of each section is replaced by a spy, so a test can
 * say it ran after an apply and never after a preview; the writes stay real.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { NextRequest } from 'next/server';

import { createContentDbFake, type ContentDbFake } from '@/tests/helpers/app/content-db-fake';
import { mockAdminUser } from '@/tests/helpers/auth';

const db = vi.hoisted(() => ({ current: null as ContentDbFake | null }));
const audit = vi.hoisted(() => ({ logAdminAction: vi.fn() }));
const after = vi.hoisted(() => ({
  documents: vi.fn(async () => {}),
  journey: vi.fn(async () => {}),
  crisis: vi.fn(() => {}),
  slots: vi.fn(async () => ({ status: 'not_needed' as const })),
  discovery: vi.fn(async (): Promise<{ status: string; message?: string }> => ({
    status: 'synced',
  })),
}));

vi.mock('@/lib/db/client', () => ({
  prisma: new Proxy({}, { get: (_target, key) => db.current?.client[key as string] }),
}));
vi.mock('@/lib/logging', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('@/lib/auth/config', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));
vi.mock('@/lib/orchestration/audit/admin-audit-logger', () => audit);
vi.mock('@/lib/app/content/knowledge-mirror', () => ({
  reconcileKnowledgeMirror: vi.fn(async () => ({ status: 'reconciled', failed: [] })),
}));
vi.mock('@/lib/app/onboarding/discovery-slots', () => ({
  resyncDiscoverySlots: after.discovery,
}));
vi.mock('@/lib/app/content/admin/documents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/app/content/admin/documents')>()),
  afterDocumentsImport: after.documents,
}));
vi.mock('@/lib/app/content/admin/journey', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/app/content/admin/journey')>()),
  afterJourneyImport: after.journey,
}));
vi.mock('@/lib/app/safety/resources-admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/app/safety/resources-admin')>()),
  afterCrisisImport: after.crisis,
}));
vi.mock('@/lib/app/slots/definitions-admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/app/slots/definitions-admin')>()),
  afterTaxonomyUpload: after.slots,
}));

import { auth } from '@/lib/auth/config';
import { logger } from '@/lib/logging';
import { seedFoundationalDocuments } from '@/lib/app/content/document-store';
import { seedPageWords } from '@/lib/app/content/page-store';
import { seedJourneyStructure } from '@/lib/app/content/journey-store';
import { seedDiscoveryQuestions } from '@/lib/app/content/question-store';
import { seedResources } from '@/lib/app/content/resource-store';
import { seedVoiceOverlays } from '@/lib/app/content/voice-overlay-store';
import { seedGoldenSetPointer } from '@/lib/app/content/golden-set-store';
import { buildFoundationalSeed } from '@/lib/app/content/seed-input/foundational-seed';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';
import { buildJourneySeed } from '@/lib/app/content/seed-input/journey-seed';
import { buildQuestionSeed } from '@/lib/app/content/seed-input/question-seed';
import { buildResourcesSeed } from '@/lib/app/content/seed-input/resources-seed';
import { buildVoiceOverlaySeed } from '@/lib/app/content/seed-input/voice-overlay-seed';
import { buildGoldenSetSeed } from '@/lib/app/content/seed-input/golden-set-seed';
import { getVoiceGoldenSet } from '@/lib/app/content/seed-input/voice-golden-set';
import { getSlotTaxonomy } from '@/lib/app/content/seed-input/slot-taxonomy';
import crisisSeedUnit from '@/prisma/seeds/app-lelanea/010-crisis-resources';
import {
  goldenSetDatasetId,
  projectGoldenSetCases,
  VOICE_CONTROL_AGENT_SLUG,
} from '@/lib/app/voice/golden-set';
import { hashDatasetCases } from '@/lib/orchestration/evaluations/datasets/hash';
import { INSTALL_ORG_ID } from '@/lib/tenancy/constants';
import { exportDocumentsFile } from '@/lib/app/content/admin/documents';
import { exportPagesFile } from '@/lib/app/content/admin/pages';
import { exportJourneyFile } from '@/lib/app/content/admin/journey';
import { exportQuestionsFile } from '@/lib/app/content/admin/questions';
import { exportResourcesFile } from '@/lib/app/content/admin/resources';
import { exportOverlaysFile } from '@/lib/app/voice/overlays-admin';
import { exportGoldenSetFile } from '@/lib/app/voice/golden-set-editor';
import { exportCrisisFile } from '@/lib/app/safety/resources-admin';
import { exportTaxonomyFile, writeTaxonomyUpload } from '@/lib/app/slots/definitions-admin';
import type { Tx } from '@/lib/app/content/admin/shared';
import {
  CONTENT_BUNDLE_SECTIONS,
  MAX_BUNDLE_BYTES,
  type ContentBundle,
  type ContentBundleSection,
} from '@/lib/app/content/bundle/format';
import {
  applyContentBundle,
  exportContentBundle,
  previewContentBundle,
} from '@/lib/app/content/bundle/service';
import { GET as exportRoute } from '@/app/api/v1/admin/app/content-bundle/export/route';
import { POST as previewRoute } from '@/app/api/v1/admin/app/content-bundle/import/preview/route';
import { POST as importRoute } from '@/app/api/v1/admin/app/content-bundle/import/route';

const NOW = new Date('2026-12-17T12:00:00Z');
/** The admin whose id must never leave in a bundle. */
const EDITOR = 'editor-who-must-not-travel';
const ALL = [...CONTENT_BUNDLE_SECTIONS];

async function seedEverything(fake: ContentDbFake) {
  const client = fake.client as unknown as PrismaClient;
  await seedFoundationalDocuments(buildFoundationalSeed(), client);
  await seedPageWords(buildPagesSeed(), client);
  await seedJourneyStructure(buildJourneySeed(), client);
  await seedDiscoveryQuestions(buildQuestionSeed(), client);
  await seedResources(buildResourcesSeed(), client);
  await seedVoiceOverlays(buildVoiceOverlaySeed(), client);
  await crisisSeedUnit.run({ prisma: client, logger });
  await writeTaxonomyUpload(fake.client as unknown as Tx, getSlotTaxonomy(), 'merge', 'seed');

  // The golden set as seed 004 leaves it: the pointer, and its dataset of prompts.
  const goldenSet = getVoiceGoldenSet();
  await seedGoldenSetPointer(buildGoldenSetSeed(goldenSet), client);
  const datasetId = goldenSetDatasetId(goldenSet.collection.version, INSTALL_ORG_ID);
  const cases = projectGoldenSetCases(goldenSet);
  fake.insert('aiDataset', {
    id: datasetId,
    name: goldenSet.dataset.name,
    description: goldenSet.dataset.description,
    tags: [...goldenSet.dataset.tags],
    caseCount: cases.length,
    contentHash: hashDatasetCases(cases),
    source: 'manual',
  });
  fake.insert(
    'aiDatasetCase',
    ...cases.map((entry, index) => ({
      id: `case-${index}`,
      datasetId,
      position: entry.position,
      input: entry.input,
      metadata: { ...entry.metadata },
    }))
  );
  fake.insert('aiAgent', {
    id: 'control',
    slug: VOICE_CONTROL_AGENT_SLUG,
    name: goldenSet.control.name,
    description: goldenSet.control.description,
    systemInstructions: goldenSet.control.systemInstructions,
  });
}

/** What a browser would send: the bundle as JSON text, parsed again. */
function roundTripped(bundle: ContentBundle): unknown {
  return JSON.parse(JSON.stringify(bundle)) as unknown;
}

/** A bundle as an editable object, every section's file open to change. */
type EditableBundle = Omit<ContentBundle, 'sections'> & {
  sections: Record<string, { file: unknown; history?: unknown }>;
};

/** A bundle as an editable object, for a test that changes what it says. */
async function editableBundle(sections: ContentBundleSection[] = ALL): Promise<EditableBundle> {
  return roundTripped(
    await exportContentBundle({ sections, includeHistory: false, now: NOW })
  ) as EditableBundle;
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.mocked(auth.api.getSession).mockResolvedValue(mockAdminUser());
  db.current = createContentDbFake();
  await seedEverything(db.current);
});

// ─── Export ─────────────────────────────────────────────────────────────────

describe('export', () => {
  const OWN_EXPORTS: Record<ContentBundleSection, () => Promise<unknown>> = {
    dataSlots: () => exportTaxonomyFile(NOW),
    documents: exportDocumentsFile,
    pages: exportPagesFile,
    journey: exportJourneyFile,
    questions: exportQuestionsFile,
    resources: exportResourcesFile,
    voiceOverlays: exportOverlaysFile,
    goldenSet: exportGoldenSetFile,
    crisisResources: exportCrisisFile,
  };

  it.each(ALL)('the %s section is byte for byte its own export', async (section) => {
    const bundle = await exportContentBundle({ sections: ALL, includeHistory: false, now: NOW });

    expect(JSON.stringify(bundle.sections[section]?.file)).toBe(
      JSON.stringify(await OWN_EXPORTS[section]())
    );
  });

  it('carries only the sections asked for, without history unless asked', async () => {
    const bundle = await exportContentBundle({
      sections: ['journey', 'documents'],
      includeHistory: false,
      now: NOW,
    });

    expect(Object.keys(bundle.sections)).toEqual(['documents', 'journey']);
    expect(bundle.sections.documents).not.toHaveProperty('history');
    expect(bundle).toMatchObject({
      format: 'lelanea-content-bundle',
      formatVersion: 1,
      exportedAt: NOW.toISOString(),
      includesHistory: false,
      skipped: [],
    });
  });

  it('with history, archives each revision and never a user id', async () => {
    // An admin edit, so a revision with an editor id is stored to leak.
    const edited = await editableBundle(['journey']);
    const modules = edited.sections.journey.file as { modules: { id: string; title: string }[] };
    const before = modules.modules[0].title;
    modules.modules[0].title = 'Retitled by an admin';
    await applyContentBundle(edited, ['journey'], false, EDITOR);
    vi.clearAllMocks();

    const bundle = await exportContentBundle({ sections: ALL, includeHistory: true, now: NOW });
    const text = JSON.stringify(bundle);

    const history = bundle.sections.journey?.history?.module?.[modules.modules[0].id];
    expect(history?.map((entry) => entry.revision)).toEqual([1, 2]);
    expect(history?.[0]).toMatchObject({ origin: 'seed', snapshot: { title: before } });
    expect(history?.[1]).toMatchObject({
      origin: 'admin',
      changedFields: ['title'],
      snapshot: { title: 'Retitled by an admin' },
    });
    // The editor's id was written beside the revision; it must not leave.
    expect(db.current!.rows('appJourneyModuleRevision').map((row) => row.editorId)).toContain(
      EDITOR
    );
    expect(text).not.toContain(EDITOR);
    expect(text).not.toContain('editorId');
    expect(text).not.toContain('orgId');
    // Every section that keeps revisions carried some.
    for (const section of ALL.filter((each) => each !== 'crisisResources')) {
      expect(Object.keys(bundle.sections[section]?.history ?? {}).length).toBeGreaterThan(0);
    }
  });

  it('lists a section with nothing stored as skipped, and exports the rest', async () => {
    const client = db.current!.client as unknown as PrismaClient;
    for (const row of db.current!.rows('appSlotDefinition')) {
      await client.appSlotDefinition.update({
        where: { id: row.id as string },
        data: { isActive: false },
      });
    }

    const bundle = await exportContentBundle({ sections: ALL, includeHistory: false, now: NOW });

    expect(bundle.sections).not.toHaveProperty('dataSlots');
    expect(bundle.skipped).toEqual([
      { section: 'dataSlots', reason: expect.stringContaining('nothing to export') },
    ]);
    expect(Object.keys(bundle.sections)).toHaveLength(ALL.length - 1);
  });
});

// ─── Import ─────────────────────────────────────────────────────────────────

describe('import', () => {
  it.each([false, true])(
    'a fresh bundle re-imports with no writes in any section (removing: %s)',
    async (removeAbsent) => {
      const bundle = await editableBundle();

      const plan = await previewContentBundle(bundle, ALL, removeAbsent, EDITOR);

      expect(plan.refusals).toEqual([]);
      expect(plan.sections.map((entry) => entry.section)).toEqual(ALL);
      for (const { section, plan: sectionPlan } of plan.sections) {
        expect({ section, writesNothing: sectionPlan.writesNothing }).toEqual({
          section,
          writesNothing: true,
        });
        // Not the empty plan of an empty file.
        expect(
          sectionPlan.sections.reduce((sum, entity) => sum + entity.unchanged.length, 0)
        ).toBeGreaterThan(0);
      }
      expect(plan.writesNothing).toBe(true);
    }
  );

  it('previews by writing and rolling back: nothing stored, nothing run after', async () => {
    const bundle = await editableBundle();
    const journey = bundle.sections.journey.file as { modules: { title: string }[] };
    journey.modules[0].title = 'Retitled in the bundle';
    const before = db.current!.fingerprint();

    const plan = await previewContentBundle(bundle, ALL, false, EDITOR);

    expect(plan.writesNothing).toBe(false);
    const journeyPlan = plan.sections.find((entry) => entry.section === 'journey')!.plan;
    expect(journeyPlan.sections.find((entity) => entity.entity === 'module')?.updates).toEqual([
      expect.objectContaining({ changedFields: ['title'] }),
    ]);
    expect(db.current!.fingerprint()).toBe(before);
    for (const spy of Object.values(after)) expect(spy).not.toHaveBeenCalled();
  });

  it('applies every chosen section, then runs each section’s after-commit work', async () => {
    const bundle = await editableBundle();
    const journey = bundle.sections.journey.file as { modules: { id: string; title: string }[] };
    journey.modules[0].title = 'Retitled in the bundle';

    const plan = await applyContentBundle(bundle, ALL, false, EDITOR);

    expect(plan.refusals).toEqual([]);
    expect(plan.afterFailures).toEqual([]);
    expect(
      db.current!.rows('appJourneyModule').find((row) => row.slug === journey.modules[0].id)
    ).toMatchObject({ title: 'Retitled in the bundle' });
    // Applied as this admin's edit, not as the bundle's history.
    expect(db.current!.rows('appJourneyModuleRevision').at(-1)).toMatchObject({
      origin: 'admin',
      editorId: EDITOR,
    });
    expect(after.journey).toHaveBeenCalledTimes(1);
    expect(after.documents).toHaveBeenCalledTimes(1);
    expect(after.slots).toHaveBeenCalledTimes(1);
    expect(after.crisis).toHaveBeenCalledTimes(1);
    expect(after.discovery).toHaveBeenCalledTimes(1);
  });

  it('applies only the sections chosen, whatever else the bundle holds', async () => {
    const bundle = await editableBundle();
    const journey = bundle.sections.journey.file as { modules: { id: string; title: string }[] };
    journey.modules[0].title = 'Not chosen';

    const plan = await applyContentBundle(bundle, ['documents'], false, EDITOR);

    expect(plan.sections.map((entry) => entry.section)).toEqual(['documents']);
    expect(
      db.current!.rows('appJourneyModule').find((row) => row.slug === journey.modules[0].id)
    ).not.toMatchObject({ title: 'Not chosen' });
    expect(after.journey).not.toHaveBeenCalled();
  });

  it('refuses the whole bundle when one section refuses, and writes nothing', async () => {
    const bundle = await editableBundle();
    const journey = bundle.sections.journey.file as { modules: { title: string }[] };
    journey.modules[0].title = 'Would apply on its own';
    // With removal on, leaving out a document a page renders is refused.
    const documents = bundle.sections.documents.file as {
      documents: { id: string }[];
      collection: { suggestedOrder: string[] };
    };
    documents.documents = documents.documents.filter((d) => d.id !== 'the_mission');
    documents.collection.suggestedOrder = documents.collection.suggestedOrder.filter(
      (id) => id !== 'the_mission'
    );
    const before = db.current!.fingerprint();

    const preview = await previewContentBundle(bundle, ALL, true, EDITOR);
    expect(preview.refusals).toEqual([
      expect.stringMatching(/^Documents: "the_mission" is missing from the file/),
    ]);

    await expect(applyContentBundle(bundle, ALL, true, EDITOR)).rejects.toMatchObject({
      status: 409,
      details: { reason: 'import_refused' },
    });
    expect(db.current!.fingerprint()).toBe(before);
    for (const spy of Object.values(after)) expect(spy).not.toHaveBeenCalled();
  });

  it('previews a resource opening a document the same bundle adds as it will apply', async () => {
    const bundle = await editableBundle();
    const documents = bundle.sections.documents.file as {
      documents: Record<string, unknown>[];
      collection: { suggestedOrder: string[] };
    };
    documents.documents.push({
      id: 'carried',
      title: 'Carried across',
      subtitle: null,
      category: 'about',
      surface: 's',
      version: '1.0',
      blocks: [{ type: 'paragraph', text: 'Arrives with the bundle.', section: null }],
    });
    documents.collection.suggestedOrder.push('carried');
    const resources = bundle.sections.resources.file as { articles: Record<string, unknown>[] };
    resources.articles.push({
      id: 'opens-carried',
      title: 'Opens it',
      subtitle: 'o',
      relatesTo: null,
      readingTime: '2 min',
      documentId: 'carried',
    });

    const plan = await previewContentBundle(bundle, ALL, false, EDITOR);
    expect(plan.refusals).toEqual([]);

    await applyContentBundle(bundle, ALL, false, EDITOR);
    const document = db.current!.rows('appFoundationalDocument').find((r) => r.slug === 'carried');
    expect(db.current!.rows('appResource').find((r) => r.slug === 'opens-carried')).toMatchObject({
      documentId: document!.id,
    });
  });

  it('says first when the Terms get a new version and everyone agrees again', async () => {
    const bundle = await editableBundle();
    const documents = bundle.sections.documents.file as {
      documents: {
        id: string;
        title: string;
        version: string;
        requiresAcknowledgement?: boolean;
        blocks: { text?: string }[];
      }[];
    };
    const terms = documents.documents.find((d) => d.requiresAcknowledgement)!;
    terms.blocks = [
      ...terms.blocks,
      { type: 'paragraph', text: 'A new clause.', section: null },
    ] as never;
    terms.version = 'bundle-2';

    const plan = await previewContentBundle(bundle, ['documents'], false, EDITOR);

    expect(plan.refusals).toEqual([]);
    expect(plan.notices).toEqual([
      `"${terms.title}" gets a new version (bundle-2), so everyone will be asked to agree to it again.`,
    ]);
  });

  it('imports an export made before pages had their own words, once that section is unticked', async () => {
    const before = await exportPagesFile();
    const older = await editableBundle(ALL.filter((section) => section !== 'pages'));
    expect(older.sections).not.toHaveProperty('pages');

    await expect(previewContentBundle(older, ALL, false, EDITOR)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('Pages, App screens and emails. Untick it'),
    });

    await applyContentBundle(older, ['documents', 'journey'], false, EDITOR);
    // The pages keep the words they had.
    expect((await exportPagesFile()).pages).toEqual(before.pages);
  });

  it('refuses a section the bundle does not hold, naming it', async () => {
    const bundle = await editableBundle(['documents']);

    await expect(
      previewContentBundle(bundle, ['documents', 'journey'], false, EDITOR)
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Journey') });
  });

  it('refuses a file that is not a bundle', async () => {
    await expect(
      previewContentBundle(await exportDocumentsFile(), ['documents'], false, EDITOR)
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('content bundle') });
  });
});

describe('what else export and import say', () => {
  it('fails the export, naming it, when a stored row cannot be written as a file', async () => {
    const client = db.current!.client as unknown as PrismaClient;
    const row = db.current!.rows('appSlotDefinition')[0];
    await client.appSlotDefinition.update({
      where: { id: row.id as string },
      data: { visibility: 'not-a-visibility' },
    });

    await expect(
      exportContentBundle({ sections: ALL, includeHistory: false, now: NOW })
    ).rejects.toMatchObject({ status: 409, details: { reason: 'unexportable' } });
  });

  it('names every section a bundle does not hold', async () => {
    const bundle = await editableBundle(['documents']);

    await expect(
      previewContentBundle(bundle, ['journey', 'resources'], false, EDITOR)
    ).rejects.toMatchObject({
      message: expect.stringContaining('Journey, Resources. Untick them'),
    });
  });

  it('reports every section whose file does not parse at once, and applies none', async () => {
    const bundle = await editableBundle(['journey', 'resources', 'voiceOverlays']);
    // Overlays parse before the transaction; resources parse inside it.
    bundle.sections.resources.file = { not: 'resources' };
    bundle.sections.voiceOverlays.file = { not: 'overlays' };
    const before = db.current!.fingerprint();
    const sections = ['journey', 'resources', 'voiceOverlays'] as const;

    const preview = await previewContentBundle(bundle, sections, false, EDITOR);

    expect(preview.refusals).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Resources: That is not a resources file\. /),
        expect.stringMatching(/^Voice overlays: That is not a voice overlays file\. /),
      ])
    );
    expect(preview.refusals.some((refusal) => refusal.startsWith('Journey:'))).toBe(false);
    await expect(applyContentBundle(bundle, sections, false, EDITOR)).rejects.toMatchObject({
      status: 409,
      details: { reason: 'import_refused' },
    });
    expect(db.current!.fingerprint()).toBe(before);
  });

  it('says the golden set goes back to draft only when its title, locale or provenance change', async () => {
    const bundle = await editableBundle(['goldenSet']);
    const file = bundle.sections.goldenSet.file as {
      goldenSet: { title: string };
      prompts: { prompt: string }[];
    };
    file.prompts[0].prompt = 'Asked in other words.';

    const promptOnly = await previewContentBundle(bundle, ['goldenSet'], false, EDITOR);
    expect(promptOnly.refusals).toEqual([]);
    expect(promptOnly.writesNothing).toBe(false);
    expect(promptOnly.notices).toEqual([]);

    file.goldenSet.title = 'Retitled elsewhere';
    const retitled = await previewContentBundle(bundle, ['goldenSet'], false, EDITOR);
    expect(retitled.notices).toEqual([expect.stringContaining('the set goes back to draft')]);
  });

  it('carries the words of the crisis regions it removed out for the audit', async () => {
    const bundle = await editableBundle(['crisisResources']);
    const file = bundle.sections.crisisResources.file as {
      regions: { region: string; emergencyNumber: string }[];
    };
    const [gone, ...rest] = file.regions;
    file.regions = rest;

    const plan = await applyContentBundle(bundle, ['crisisResources'], true, EDITOR);

    expect(plan.audit.crisisResources).toEqual({
      removedRegions: {
        [gone.region]: expect.objectContaining({ emergencyNumber: gone.emergencyNumber }),
      },
    });
  });

  it('says which signed-off words go back to draft, and carries data-slot changes', async () => {
    const bundle = await editableBundle(['dataSlots', 'voiceOverlays', 'questions']);
    const slots = bundle.sections.dataSlots.file as { slots: { description: string }[] };
    slots.slots[0].description = 'Reworded in another environment.';
    const overlays = bundle.sections.voiceOverlays.file as { overlays: { label: string }[] };
    overlays.overlays[0].label = 'Relabelled';
    const questions = bundle.sections.questions.file as { questions: { text: string }[] };
    questions.questions[0].text = 'Asked another way?';

    const plan = await applyContentBundle(
      bundle,
      ['dataSlots', 'voiceOverlays', 'questions'],
      false,
      EDITOR
    );

    expect(plan.notices).toEqual([
      'Voice overlays that this import changes go back to draft until they are signed off again.',
    ]);
    const slotPlan = plan.sections.find((entry) => entry.section === 'dataSlots')!.plan;
    expect(slotPlan.sections[0].updates).toEqual([
      expect.objectContaining({ changedFields: ['description'] }),
    ]);
    const history = (
      await exportContentBundle({ sections: ['questions'], includeHistory: true, now: NOW })
    ).sections.questions?.history?.question;
    expect(Object.values(history ?? {}).some((revisions) => revisions.length === 2)).toBe(true);
  });

  it('reports after-commit work that failed, and still runs the rest', async () => {
    after.journey.mockRejectedValueOnce(new Error('registry unavailable'));
    const bundle = await editableBundle(['documents', 'journey']);
    const journey = bundle.sections.journey.file as { modules: { title: string }[] };
    journey.modules[0].title = 'Committed regardless';

    const plan = await applyContentBundle(bundle, ['documents', 'journey'], false, EDITOR);

    expect(plan.afterFailures).toEqual([
      expect.stringContaining('Journey imported, but the work that follows it did not finish'),
    ]);
    expect(after.documents).toHaveBeenCalledTimes(1);
  });

  it('reports a data-slot re-sync that returned a failure rather than throwing', async () => {
    after.discovery.mockResolvedValueOnce({ status: 'failed', message: 'slot sync down' });
    const bundle = await editableBundle(['questions']);
    const questions = bundle.sections.questions.file as { questions: { text: string }[] };
    questions.questions[0].text = 'Asked another way?';

    const plan = await applyContentBundle(bundle, ['questions'], false, EDITOR);

    expect(plan.afterFailures).toEqual([
      expect.stringContaining('Discovery questions imported, but the work that follows it'),
    ]);
  });
});

// ─── Routes ─────────────────────────────────────────────────────────────────

const BASE = 'https://lelanea.com/api/v1/admin/app/content-bundle';

function req(method: string, path: string, body?: string, headers: HeadersInit = {}): NextRequest {
  const request = new Request(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });
  return Object.assign(request, { nextUrl: new URL(request.url) }) as unknown as NextRequest;
}

describe('routes', () => {
  it('export: an attachment of the sections asked for, audited', async () => {
    const response = await exportRoute(req('GET', '/export?sections=journey&history=true'));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toMatch(
      /^attachment; filename="lelanea-content-\d{4}-\d{2}-\d{2}\.json"$/
    );
    const bundle = (await response.json()) as ContentBundle;
    expect(Object.keys(bundle.sections)).toEqual(['journey']);
    expect(bundle.includesHistory).toBe(true);
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'app_content.bundle.export',
        metadata: { sections: ['journey'], skipped: [], includesHistory: true },
      })
    );
  });

  it('export: refuses a section that does not exist', async () => {
    const response = await exportRoute(req('GET', '/export?sections=journey,waitlist'));
    expect(response.status).toBe(400);
  });

  it('preview: refuses a body over the bundle cap before reading it, and writes nothing', async () => {
    const before = db.current!.fingerprint();
    const response = await previewRoute(
      req('POST', '/import/preview', '{}', { 'content-length': String(MAX_BUNDLE_BYTES + 1) })
    );

    expect(response.status).toBe(413);
    expect(db.current!.fingerprint()).toBe(before);
  });

  it('preview: accepts a body over the single-file 1 MB cap', async () => {
    const bundle = await editableBundle(['documents']);
    // Padding inside the archive, which import never reads.
    bundle.sections.documents.history = {
      padding: { x: [{ snapshot: { text: 'x'.repeat(1_200_000) } }] },
    };
    const body = JSON.stringify({ bundle, sections: ['documents'] });
    expect(body.length).toBeGreaterThan(1_000_000);

    const response = await previewRoute(req('POST', '/import/preview', body));

    expect(response.status).toBe(200);
  });

  it('import: applies and audits what it wrote; a repeat writes and audits nothing', async () => {
    const bundle = await editableBundle(['journey']);
    const journey = bundle.sections.journey.file as { modules: { title: string }[] };
    journey.modules[0].title = 'Through the route';
    const body = JSON.stringify({ bundle, sections: ['journey'] });

    const first = await importRoute(req('POST', '/import', body));
    expect(first.status).toBe(200);
    expect(audit.logAdminAction).toHaveBeenCalledTimes(1);
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'app_content.bundle.import' })
    );

    const second = await importRoute(req('POST', '/import', body));
    expect(second.status).toBe(200);
    const { data } = (await second.json()) as { data: { plan: { writesNothing: boolean } } };
    expect(data.plan.writesNothing).toBe(true);
    expect(audit.logAdminAction).toHaveBeenCalledTimes(1);
  });

  it('export: with no sections named, all of them; names what it skipped', async () => {
    const client = db.current!.client as unknown as PrismaClient;
    for (const row of db.current!.rows('appSlotDefinition')) {
      await client.appSlotDefinition.update({
        where: { id: row.id as string },
        data: { isActive: false },
      });
    }

    const response = await exportRoute(req('GET', '/export?sections='));

    expect(response.status).toBe(200);
    expect(audit.logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ skipped: ['dataSlots'], includesHistory: false }),
      })
    );
  });

  it('import: audits what it created and removed, and after-commit work that failed', async () => {
    const bundle = await editableBundle(['documents']);
    const file = bundle.sections.documents.file as {
      documents: Record<string, unknown>[];
      collection: { suggestedOrder: string[]; title: string };
    };
    const original = structuredClone(file);
    // The collection's own framing is a section with no "kept" list.
    file.collection.title = 'Retitled collection';
    file.documents.push({
      id: 'loose',
      title: 'Loose',
      subtitle: null,
      category: 'about',
      surface: 's',
      version: '1.0',
      blocks: [{ type: 'paragraph', text: 'Nothing reads this.', section: null }],
    });
    file.collection.suggestedOrder.push('loose');
    after.documents.mockRejectedValueOnce(new Error('mirror down'));

    await importRoute(req('POST', '/import', JSON.stringify({ bundle, sections: ['documents'] })));
    expect(audit.logAdminAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          sections: [
            {
              section: 'documents',
              entities: [
                expect.not.objectContaining({ kept: expect.anything() }),
                expect.objectContaining({ entity: 'document', created: ['loose'] }),
              ],
            },
          ],
          afterFailures: [expect.stringContaining('Documents imported')],
        }),
      })
    );

    // As it was, keeping the new title, so this import's only change is the removal.
    bundle.sections.documents.file = {
      ...original,
      collection: { ...original.collection, title: file.collection.title },
    };
    await importRoute(
      req(
        'POST',
        '/import',
        JSON.stringify({ bundle, sections: ['documents'], removeAbsent: true })
      )
    );
    expect(audit.logAdminAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          removeAbsent: true,
          sections: [
            {
              section: 'documents',
              entities: [expect.objectContaining({ removed: ['loose'], kept: [] })],
            },
          ],
        }),
      })
    );
  });
});
