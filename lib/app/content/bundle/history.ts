/**
 * Each section's version history as a content bundle archives it (t-197).
 *
 * **An allowlist, not a denylist.** Every revision table here also holds the
 * row's generated id, its parent's generated id, its org and its `editorId`.
 * None of those means anything in another database, and `editorId` is personal
 * data, so a snapshot is built from the content columns named below and nothing
 * else. A column added to a revision table stays out of the bundle until it is
 * named here, which is the safe way round. The names are typed against the
 * Prisma rows, so renaming one breaks the build.
 *
 * Import never replays any of it (owner ruling, 17 Dec 2026).
 */

import type { BundleHistory, BundleRevision } from '@/lib/app/content/bundle/format';
import type { ContentBundleSection } from '@/lib/app/content/bundle/format';
import { prisma } from '@/lib/db/client';

interface RevisionRow {
  changedFields: string[];
  origin: string;
  changedAt: Date;
}

/** Rows grouped by item, oldest revision first, each reduced to the named columns. */
function archive<R extends RevisionRow, K extends keyof R & string>(
  rows: readonly R[],
  keyOf: (row: R) => string,
  revisionOf: (row: R) => number,
  fields: readonly K[]
): Record<string, BundleRevision[]> {
  const byItem: Record<string, BundleRevision[]> = {};
  const ordered = [...rows].sort(
    (a, b) => keyOf(a).localeCompare(keyOf(b)) || revisionOf(a) - revisionOf(b)
  );
  for (const row of ordered) {
    (byItem[keyOf(row)] ??= []).push({
      revision: revisionOf(row),
      origin: row.origin,
      changedAt: row.changedAt.toISOString(),
      changedFields: [...row.changedFields],
      snapshot: Object.fromEntries(fields.map((field) => [field, row[field]])),
    });
  }
  return byItem;
}

const READERS: Readonly<Record<ContentBundleSection, () => Promise<BundleHistory>>> = {
  dataSlots: async () => ({
    slot: archive(
      await prisma.appSlotDefinitionRevision.findMany(),
      (row) => row.slotSlug,
      (row) => row.version,
      [
        'group',
        'description',
        'visibility',
        'mode',
        'dataType',
        'sensitivity',
        'priorityWeight',
        'isActive',
      ]
    ),
  }),

  documents: async () => ({
    document: archive(
      await prisma.appFoundationalDocumentRevision.findMany(),
      (row) => row.documentSlug,
      (row) => row.revision,
      [
        'position',
        'title',
        'subtitle',
        'category',
        'surface',
        'requiresAcknowledgement',
        'placeholders',
        'renderStyle',
        'renderNote',
        'blocks',
        'version',
        'locale',
      ]
    ),
  }),

  pages: async () => ({
    page: archive(
      await prisma.appPageRevision.findMany(),
      (row) => row.pageSlug,
      (row) => row.revision,
      ['words', 'note']
    ),
  }),

  journey: async () => {
    const [tiers, modules] = await Promise.all([
      prisma.appJourneyTierRevision.findMany(),
      prisma.appJourneyModuleRevision.findMany(),
    ]);
    return {
      tier: archive(
        tiers,
        (row) => row.tierSlug,
        (row) => row.revision,
        ['label', 'intent']
      ),
      module: archive(
        modules,
        (row) => row.moduleSlug,
        (row) => row.revision,
        ['displayNumber', 'title', 'subtitle', 'chartTitle', 'phases', 'phaseTiers', 'produces']
      ),
    };
  },

  questions: async () => {
    const [sets, questions] = await Promise.all([
      prisma.appQuestionSetRevision.findMany(),
      prisma.appDiscoveryQuestionRevision.findMany(),
    ]);
    return {
      set: archive(
        sets,
        (row) => row.setSlug,
        (row) => row.revision,
        ['title', 'chartTitle', 'phase', 'preamble', 'pacing', 'version', 'locale']
      ),
      question: archive(
        questions,
        (row) => row.questionSlug,
        (row) => row.revision,
        ['number', 'text', 'inputType', 'hint', 'conditionalFollowUp', 'weight']
      ),
    };
  },

  resources: async () => {
    const [resources, words] = await Promise.all([
      prisma.appResourceRevision.findMany(),
      prisma.appResourceWordsRevision.findMany(),
    ]);
    return {
      resource: archive(
        resources,
        (row) => row.resourceSlug,
        (row) => row.revision,
        [
          'kind',
          'position',
          'title',
          'subtitle',
          'relatesTo',
          'duration',
          'readingTime',
          'href',
          'documentSlug',
          'retired',
        ]
      ),
      words: archive(
        words,
        (row) => row.wordsKey,
        (row) => row.revision,
        ['quote', 'paragraphs', 'sourceCollection', 'sourceId']
      ),
    };
  },

  voiceOverlays: async () => {
    const [sets, overlays] = await Promise.all([
      prisma.appVoiceOverlaySetRevision.findMany(),
      prisma.appVoiceOverlayRevision.findMany(),
    ]);
    return {
      set: archive(
        sets,
        (row) => row.setSlug,
        (row) => row.revision,
        ['title', 'version', 'locale', 'provenance', 'exemplars', 'coreOnly', 'leanings', 'status']
      ),
      overlay: archive(
        overlays,
        (row) => row.situation,
        (row) => row.revision,
        ['position', 'label', 'reviewerNote', 'heading', 'lines', 'exemplarQuery', 'status']
      ),
    };
  },

  goldenSet: async () => ({
    set: archive(
      await prisma.appVoiceGoldenSetRevision.findMany(),
      (row) => row.setSlug,
      (row) => row.revision,
      ['title', 'version', 'locale', 'provenance', 'status']
    ),
  }),

  // The crisis copy and regions keep a version counter and no revision rows.
  crisisResources: () => Promise.resolve({}),
};

/** One section's history, as the bundle carries it. */
export function readSectionHistory(section: ContentBundleSection): Promise<BundleHistory> {
  return READERS[section]();
}
