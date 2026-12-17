/**
 * What the content bundle does with each of its sections (t-197), built on
 * that section's own services and nothing else.
 *
 * - **Export** is the function the section's own export route calls, so a
 *   bundle section is byte-for-byte that section's single file.
 * - **Import** parses with the section's own schema, then writes through the
 *   section's own `write…Import`, the body of its single-file apply, handed
 *   the bundle's transaction. Same planner, same refusals, same revisions.
 * - **After commit**, each runs what its single-file apply runs: the
 *   knowledge mirror, the module definitions, the discovery and global data
 *   slot re-syncs, the crisis cache.
 *
 * Each section is a closure, so the parsed file's type never has to be erased
 * and cast back: `prepare` parses, and what it returns can only write that file.
 */

import { ConflictError } from '@/lib/api/errors';
import type { ContentBundleSection } from '@/lib/app/content/bundle/format';
import {
  afterDocumentsImport,
  exportDocumentsFile,
  parseDocumentsFile,
  writeDocumentsImport,
} from '@/lib/app/content/admin/documents';
import {
  afterJourneyImport,
  exportJourneyFile,
  parseJourneyFile,
  writeJourneyImport,
} from '@/lib/app/content/admin/journey';
import {
  exportQuestionsFile,
  parseQuestionsFile,
  writeQuestionsImport,
} from '@/lib/app/content/admin/questions';
import {
  exportResourcesFile,
  parseResourcesFile,
  writeResourcesImport,
} from '@/lib/app/content/admin/resources';
import {
  sectionsWriteNothing,
  type ContentImportPlan,
  type ImportPlanSection,
  type Tx,
} from '@/lib/app/content/admin/shared';
import {
  exportOverlaysFile,
  parseOverlaysFile,
  writeOverlaysImport,
} from '@/lib/app/voice/overlays-admin';
import {
  exportGoldenSetFile,
  parseGoldenSetFile,
  writeGoldenSetImport,
} from '@/lib/app/voice/golden-set-editor';
import {
  afterCrisisImport,
  exportCrisisFile,
  parseCrisisFile,
  writeCrisisImport,
} from '@/lib/app/safety/resources-admin';
import {
  afterTaxonomyUpload,
  exportTaxonomyFile,
  parseTaxonomyUploadFile,
  writeTaxonomyUpload,
  type SlotUploadPlan,
} from '@/lib/app/slots/definitions-admin';
import { resyncDiscoverySlots } from '@/lib/app/onboarding/discovery-slots';

/** One section's import, written inside the bundle's transaction. */
export interface WrittenSection {
  plan: ContentImportPlan;
  /** What the admin should know before applying, beyond the plan: a re-agreement, a return to draft. */
  notices: string[];
  /** Run once the bundle's transaction has committed. Never on a preview. */
  after(): Promise<void>;
}

/** A section's file, parsed, ready to write. */
export interface PreparedSection {
  write(tx: Tx, removeAbsent: boolean, editorId: string): Promise<WrittenSection>;
}

export interface SectionDefinition {
  exportFile(now: Date): Promise<unknown>;
  /** Parse the section's file with its own schema. Throws a ValidationError naming every problem. */
  prepare(raw: unknown): PreparedSection | Promise<PreparedSection>;
}

/** A changed section's words go back to draft until signed off: said before anyone applies. */
function draftNotice(plan: ContentImportPlan, what: string): string[] {
  return plan.writesNothing
    ? []
    : [`${what} that this import changes go back to draft until they are signed off again.`];
}

/** A taxonomy upload plan as the bundle's preview shows every section. */
export function taxonomyPlanSection(plan: SlotUploadPlan): ContentImportPlan {
  const item = (change: { slug: string; changedFields: string[] }) => ({
    key: change.slug,
    changedFields: change.changedFields,
  });
  const section: ImportPlanSection = {
    entity: 'slot',
    label: 'Data slots',
    creates: plan.creates.map(item),
    updates: plan.updates.map(item),
    removals: plan.retirements.map(item),
    removalKind: 'retire',
    unchanged: plan.unchanged,
    skippedRetired: plan.skippedRetired,
    kept: plan.mode === 'merge' ? plan.absentFromFile : [],
  };
  return {
    collection: 'data slots',
    sections: [section],
    refusals: [],
    writesNothing: sectionsWriteNothing([section]),
  };
}

export const SECTION_DEFINITIONS: Readonly<Record<ContentBundleSection, SectionDefinition>> = {
  dataSlots: {
    exportFile: (now) => exportTaxonomyFile(now),
    prepare: (raw) => {
      const file = parseTaxonomyUploadFile(raw);
      return {
        write: async (tx, removeAbsent, editorId) => {
          // "Also remove what the file leaves out" is the taxonomy's `replace`.
          const uploaded = await writeTaxonomyUpload(
            tx,
            file,
            removeAbsent ? 'replace' : 'merge',
            editorId
          );
          return {
            plan: taxonomyPlanSection(uploaded),
            notices: [],
            after: async () => {
              await afterTaxonomyUpload(uploaded);
            },
          };
        },
      };
    },
  },

  documents: {
    exportFile: () => exportDocumentsFile(),
    prepare: (raw) => {
      const file = parseDocumentsFile(raw);
      return {
        write: async (tx, removeAbsent, editorId) => {
          const plan = await writeDocumentsImport(tx, file, removeAbsent, editorId);
          // Owner ruling, 17 Dec 2026: a bundle may give the Disclaimer or the
          // Terms a new version, and the preview says so plainly first.
          const updates = plan.sections.find((section) => section.entity === 'document')?.updates;
          const notices = (updates ?? []).flatMap((change) => {
            const document = file.documents.find((entry) => entry.id === change.key);
            if (!document?.requiresAcknowledgement || !change.changedFields.includes('version')) {
              return [];
            }
            return [
              `"${document.title}" gets a new version (${document.version}), so everyone will be asked to agree to it again.`,
            ];
          });
          return { plan, notices, after: () => afterDocumentsImport(plan) };
        },
      };
    },
  },

  journey: {
    exportFile: () => exportJourneyFile(),
    prepare: (raw) => {
      const file = parseJourneyFile(raw);
      return {
        write: async (tx, removeAbsent, editorId) => {
          const plan = await writeJourneyImport(tx, file, removeAbsent, editorId);
          return { plan, notices: [], after: () => afterJourneyImport(plan) };
        },
      };
    },
  },

  questions: {
    exportFile: () => exportQuestionsFile(),
    prepare: (raw) => {
      const file = parseQuestionsFile(raw);
      return {
        write: async (tx, removeAbsent, editorId) => {
          const plan = await writeQuestionsImport(tx, file, removeAbsent, editorId);
          return {
            plan,
            notices: [],
            // Run whether or not it wrote, as the single-file import does
            // (`registry.ts`): a run with nothing to change writes nothing,
            // and it is how a failed earlier re-sync gets repaired.
            after: async () => {
              await resyncDiscoverySlots({ source: 'content-bundle', questionId: null });
            },
          };
        },
      };
    },
  },

  resources: {
    exportFile: () => exportResourcesFile(),
    // Parsed inside the transaction, not before it: the schema checks every
    // article against the stored documents, and the documents section has
    // already written this bundle's into `tx` by the time this runs.
    prepare: (raw) => ({
      write: async (tx, removeAbsent, editorId) => ({
        plan: await writeResourcesImport(
          tx,
          await parseResourcesFile(raw, tx),
          removeAbsent,
          editorId
        ),
        notices: [],
        after: async () => {},
      }),
    }),
  },

  voiceOverlays: {
    exportFile: () => exportOverlaysFile(),
    prepare: (raw) => {
      const file = parseOverlaysFile(raw);
      return {
        write: async (tx, removeAbsent, editorId) => {
          const plan = await writeOverlaysImport(tx, file, removeAbsent, editorId);
          return { plan, notices: draftNotice(plan, 'Voice overlays'), after: async () => {} };
        },
      };
    },
  },

  goldenSet: {
    exportFile: () => exportGoldenSetFile(),
    prepare: (raw) => {
      const file = parseGoldenSetFile(raw);
      return {
        write: async (tx, removeAbsent, editorId) => {
          const plan = await writeGoldenSetImport(tx, file, removeAbsent, editorId);
          return { plan, notices: draftNotice(plan, 'Golden set prompts'), after: async () => {} };
        },
      };
    },
  },

  crisisResources: {
    exportFile: () => exportCrisisFile(),
    prepare: (raw) => {
      const file = parseCrisisFile(raw);
      return {
        write: async (tx, removeAbsent) => {
          const { plan } = await writeCrisisImport(tx, file, removeAbsent);
          return {
            plan,
            notices: draftNotice(plan, 'Crisis resources'),
            after: () => {
              afterCrisisImport(plan);
              return Promise.resolve();
            },
          };
        },
      };
    },
  },
};

/** Whether an export refused because there was nothing stored to write. */
export function isNothingToExport(error: unknown): error is ConflictError {
  return error instanceof ConflictError && error.details?.reason === 'nothing_to_export';
}
