/**
 * The content bundle's shape (f-content-seeds t-197): one file carrying any of
 * the admin's content sections, so content edited in one environment can
 * be carried to another in one export and one import.
 *
 * Client-safe on purpose: the admin dialog imports the section keys, their
 * labels and the request shapes from here, so nothing in this module may reach
 * the database or a seed file.
 *
 * ## What a section holds
 *
 * `file` is **exactly** what that section's own export writes, built by the
 * same function, so a bundle section and a single-collection file cannot drift
 * apart. `history`, present only when the admin asked for it, is each item's
 * revisions as an archive. Import never replays it (owner ruling, 17 Dec 2026):
 * revision numbers belong to each database, so the current state is applied as
 * new `origin: admin` revisions, the same as a single-file import.
 *
 * A bundle never carries a user id. A revision's `editorId` names an account
 * in the database it came from, which means nothing in another one and is
 * personal data, so history is built from an allowlist of content columns.
 *
 * @see .context/app/content.md — "Moving content between environments"
 */

import { z } from 'zod';

import type { ContentImportPlan } from '@/lib/app/content/admin/shared';

/** The literal in every bundle's `format`. */
export const CONTENT_BUNDLE_FORMAT = 'lelanea-content-bundle';

/** Raised when the shape changes in a way an older importer cannot read. */
export const CONTENT_BUNDLE_FORMAT_VERSION = 1;

/**
 * The sections, in the order an import applies them. Data slots come first and
 * the journey before the questions and resources, which name its modules;
 * documents come before resources, which open them. Preview runs in the same
 * order, so a resource opening a document the same bundle adds is previewed
 * as it will apply.
 */
export const CONTENT_BUNDLE_SECTIONS = [
  'dataSlots',
  'documents',
  'pages',
  'journey',
  'questions',
  'resources',
  'voiceOverlays',
  'goldenSet',
  'crisisResources',
] as const;

export type ContentBundleSection = (typeof CONTENT_BUNDLE_SECTIONS)[number];

/** What an admin calls each section, and what the ⓘ beside its box says. */
export const CONTENT_BUNDLE_SECTION_COPY: Readonly<
  Record<ContentBundleSection, { label: string; help: string }>
> = {
  dataSlots: {
    label: 'Data-slot taxonomy',
    help: 'The data slots the AI asks about, active ones only, as the Data slots page exports them.',
  },
  documents: {
    label: 'Documents',
    help: 'Her foundational documents, including the Disclaimer and the Terms, with their section keys and versions.',
  },
  pages: {
    label: 'Pages, App screens and emails',
    help: 'The words that belong to one page of the website, one App screen or one email. Which there are is fixed in code, so an import changes words only.',
  },
  journey: {
    label: 'Journey',
    help: 'The journey, tier and module text. The structure itself is fixed in code, so an import changes words only.',
  },
  questions: {
    label: 'Discovery questions',
    help: 'The onboarding question set and its questions.',
  },
  resources: {
    label: 'Resources',
    help: 'The videos, audio and articles, retired ones included, and the words that introduce them.',
  },
  voiceOverlays: {
    label: 'Voice overlays',
    help: 'The overlay set and each situation’s overlay. Anything an import changes returns to draft until it is signed off again.',
  },
  goldenSet: {
    label: 'Golden set',
    help: 'The voice golden set’s current version and its prompts. A change returns it to draft.',
  },
  crisisResources: {
    label: 'Crisis resources',
    help: 'The crisis copy and every region’s helplines. Anything an import changes is a draft until it is signed off again. These have no version history.',
  },
};

/**
 * The largest bundle import accepted, in bytes (owner ruling, 17 Dec 2026).
 * A single-file import stays at 1 MB; a bundle carrying history is larger.
 * Refused before the body is parsed.
 */
export const MAX_BUNDLE_BYTES = 10_000_000;

// ─── The file ───────────────────────────────────────────────────────────────

/** One past revision of one item, as the bundle archives it. */
export interface BundleRevision {
  revision: number;
  /** `seed` or `admin`, as the database recorded it. */
  origin: string;
  changedAt: string;
  changedFields: string[];
  /** The item's content columns as they stood: never an id, never an editor. */
  snapshot: Record<string, unknown>;
}

/** Entity → item key → its revisions, oldest first. */
export type BundleHistory = Record<string, Record<string, BundleRevision[]>>;

export interface BundleSectionEntry {
  file: unknown;
  history?: BundleHistory;
}

export interface ContentBundle {
  format: typeof CONTENT_BUNDLE_FORMAT;
  formatVersion: typeof CONTENT_BUNDLE_FORMAT_VERSION;
  exportedAt: string;
  /**
   * What exported it. Shown on import; the sections' own schemas decide what
   * parses. Not the platform version: Sunrise guards which routes may reach
   * `SUNRISE_VERSION` (`tests/unit/sunrise-version-disclosure.test.ts`), and
   * the app and Daybreak versions already name the build.
   */
  versions: { app: string; daybreak: string };
  includesHistory: boolean;
  sections: Partial<Record<ContentBundleSection, BundleSectionEntry>>;
  /** Sections asked for and left out, with why: nothing stored to export. */
  skipped: { section: ContentBundleSection; reason: string }[];
}

const sectionEntrySchema = z.strictObject({
  file: z.unknown(),
  // An archive: carried, shown, never applied, so not parsed further.
  history: z.unknown().optional(),
});

/** The envelope. Each section's `file` is parsed later, with that section's own schema. */
export const contentBundleSchema = z.strictObject({
  format: z.literal(CONTENT_BUNDLE_FORMAT),
  formatVersion: z.literal(CONTENT_BUNDLE_FORMAT_VERSION),
  exportedAt: z.string(),
  versions: z.strictObject({ app: z.string(), daybreak: z.string() }),
  includesHistory: z.boolean(),
  sections: z.strictObject({
    dataSlots: sectionEntrySchema.optional(),
    documents: sectionEntrySchema.optional(),
    pages: sectionEntrySchema.optional(),
    journey: sectionEntrySchema.optional(),
    questions: sectionEntrySchema.optional(),
    resources: sectionEntrySchema.optional(),
    voiceOverlays: sectionEntrySchema.optional(),
    goldenSet: sectionEntrySchema.optional(),
    crisisResources: sectionEntrySchema.optional(),
  } satisfies Record<ContentBundleSection, unknown>),
  skipped: z.array(
    z.strictObject({ section: z.enum(CONTENT_BUNDLE_SECTIONS), reason: z.string() })
  ),
});

// ─── Plans ──────────────────────────────────────────────────────────────────

/** One section's part of a bundle plan. */
export interface BundleSectionPlan {
  section: ContentBundleSection;
  label: string;
  plan: ContentImportPlan;
  notices: string[];
}

/** Everything a bundle would do, and why it may not. */
export interface ContentBundlePlan {
  /** Where the bundle came from, as its header says. */
  source: Pick<ContentBundle, 'exportedAt' | 'versions' | 'includesHistory'>;
  sections: BundleSectionPlan[];
  /** Every section's refusals, each led by the section's name. Non-empty means apply refuses. */
  refusals: string[];
  notices: string[];
  writesNothing: boolean;
  /**
   * After an apply only: after-commit work that failed. The import itself has
   * committed; each names its own remedy (`afterFailures` is logged too).
   */
  afterFailures?: string[];
}

// ─── Requests ───────────────────────────────────────────────────────────────

const sectionListSchema = z
  .array(z.enum(CONTENT_BUNDLE_SECTIONS))
  .min(1, 'Choose at least one section.')
  .refine((sections) => new Set(sections).size === sections.length, 'A section is named twice.');

/** `GET …/export?sections=documents,journey&history=true` */
export const bundleExportQuerySchema = z.strictObject({
  sections: z
    .string()
    .optional()
    .transform((value) =>
      value === undefined || value === '' ? [...CONTENT_BUNDLE_SECTIONS] : value.split(',')
    )
    .pipe(sectionListSchema),
  history: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

/**
 * `POST …/import/preview` and `POST …/import`: the bundle, the sections of it
 * to apply, and whether each also removes what its file leaves out. Sent with
 * the preview and the apply alike, so what was previewed is what applies.
 */
export const bundleImportRequestSchema = z.strictObject({
  bundle: z.unknown(),
  sections: sectionListSchema,
  removeAbsent: z.boolean().optional().default(false),
});

export type BundleImportRequest = z.infer<typeof bundleImportRequestSchema>;

/** A bundle as an importer has read it: the envelope checked, each section's file not yet. */
export type ParsedContentBundle = z.infer<typeof contentBundleSchema>;
