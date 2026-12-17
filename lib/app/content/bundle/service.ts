/**
 * Export and import every admin content section as one bundle (f-content-seeds
 * t-197), so content edited in one environment reaches another in one step.
 *
 * ## One transaction, and a preview that is the apply rolled back
 *
 * Apply writes every chosen section inside one transaction, in the order
 * `CONTENT_BUNDLE_SECTIONS` gives, and refuses the whole bundle (409
 * `import_refused`) if any section's plan carries a refusal: the rule a
 * single-file import follows, held across sections.
 *
 * Preview runs exactly that, then rolls the transaction back. Planning each
 * section on its own against the rows as they stand would be wrong for a
 * bundle: a resource that opens a document the same bundle adds would preview
 * as refused and then apply cleanly. Running the real writes and discarding
 * them makes the preview the apply, section by section, and still commits
 * nothing. The after-commit work (knowledge mirror, module definitions, data
 * slot re-syncs, crisis cache) runs only after an apply commits.
 *
 * Every section is planned even after one refuses, so the admin sees every
 * refusal at once. Sections after a refused one are planned against rows
 * without its writes. A section that refuses by throwing (its file does not
 * parse, the golden set would lose a kind, an article opens a document that is
 * nowhere) is caught and shown as that section's refusal, like any other.
 *
 * ## History is an archive
 *
 * Owner ruling, 17 Dec 2026: a bundle's history is never replayed. See
 * `format.ts`.
 */

import { z } from 'zod';

import { APIError, ValidationError } from '@/lib/api/errors';
import { importRefused } from '@/lib/app/content/admin/shared';
import type { Tx } from '@/lib/app/content/admin/shared';
import {
  CONTENT_BUNDLE_FORMAT,
  CONTENT_BUNDLE_FORMAT_VERSION,
  CONTENT_BUNDLE_SECTIONS,
  CONTENT_BUNDLE_SECTION_COPY,
  contentBundleSchema,
  type ContentBundle,
  type ContentBundlePlan,
  type ContentBundleSection,
} from '@/lib/app/content/bundle/format';
import { readSectionHistory } from '@/lib/app/content/bundle/history';
import {
  isNothingToExport,
  SECTION_DEFINITIONS,
  type PreparedSection,
  type WrittenSection,
} from '@/lib/app/content/bundle/sections';
import { APP_VERSION } from '@/lib/app-version';
import { DAYBREAK_VERSION } from '@/lib/daybreak-version';
import { executeTransaction } from '@/lib/db/utils';
import { logger } from '@/lib/logging';

/**
 * Eight sections in one transaction, each allowed 30 seconds on its own
 * (`IMPORT_TX_TIMEOUT_MS`). A ceiling, not an expectation: a bundle of real
 * content is a few hundred rows.
 */
export const BUNDLE_TX_TIMEOUT_MS = 120_000;

/** In the order they apply, whatever order they were asked for in. */
function inOrder(sections: readonly ContentBundleSection[]): ContentBundleSection[] {
  return CONTENT_BUNDLE_SECTIONS.filter((section) => sections.includes(section));
}

// ─── Export ─────────────────────────────────────────────────────────────────

/** `lelanea-content-2026-12-17.json` */
export function contentBundleFilename(now: Date): string {
  return `lelanea-content-${now.toISOString().slice(0, 10)}.json`;
}

/**
 * The chosen sections as one bundle. A section with nothing stored (never
 * seeded, or every data slot retired) is listed under `skipped` with its own
 * export's reason rather than failing the rest. Any other refusal, such as a
 * stored row its file format cannot hold, fails the export, as it fails that
 * section's own.
 */
export async function exportContentBundle(options: {
  sections: readonly ContentBundleSection[];
  includeHistory: boolean;
  now: Date;
}): Promise<ContentBundle> {
  const bundle: ContentBundle = {
    format: CONTENT_BUNDLE_FORMAT,
    formatVersion: CONTENT_BUNDLE_FORMAT_VERSION,
    exportedAt: options.now.toISOString(),
    versions: { app: APP_VERSION, daybreak: DAYBREAK_VERSION },
    includesHistory: options.includeHistory,
    sections: {},
    skipped: [],
  };
  for (const section of inOrder(options.sections)) {
    let file: unknown;
    try {
      file = await SECTION_DEFINITIONS[section].exportFile(options.now);
    } catch (error) {
      if (!isNothingToExport(error)) throw error;
      bundle.skipped.push({ section, reason: error.message });
      continue;
    }
    bundle.sections[section] = options.includeHistory
      ? { file, history: await readSectionHistory(section) }
      : { file };
  }
  return bundle;
}

// ─── Import ─────────────────────────────────────────────────────────────────

interface Prepared {
  source: ContentBundlePlan['source'];
  sections: { section: ContentBundleSection; prepared: PreparedSection }[];
}

/** Parse the envelope and every chosen section's file, before any transaction opens. */
async function prepare(raw: unknown, sections: readonly ContentBundleSection[]): Promise<Prepared> {
  const parsed = contentBundleSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError('That is not a content bundle exported from this admin', {
      errors: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }
  const bundle = parsed.data;
  const missing = inOrder(sections).filter((section) => !bundle.sections[section]);
  if (missing.length > 0) {
    throw new ValidationError(
      `This bundle does not hold ${missing.map((section) => CONTENT_BUNDLE_SECTION_COPY[section].label).join(', ')}. Untick ${missing.length === 1 ? 'it' : 'them'}, or export again with ${missing.length === 1 ? 'it' : 'them'} included.`
    );
  }
  const prepared: Prepared['sections'] = [];
  for (const section of inOrder(sections)) {
    let each: PreparedSection;
    try {
      each = await SECTION_DEFINITIONS[section].prepare(bundle.sections[section]!.file);
    } catch (error) {
      each = refusedPrepared(refusedSection(section, error));
    }
    prepared.push({ section, prepared: each });
  }
  return {
    source: {
      exportedAt: bundle.exportedAt,
      versions: bundle.versions,
      includesHistory: bundle.includesHistory,
    },
    sections: prepared,
  };
}

/** The `errors` a ValidationError from `parseContentFile` carries. */
const issueListSchema = z.array(z.object({ path: z.string().optional(), message: z.string() }));

/**
 * A section that refused by throwing, as a plan carrying the refusal. Only the
 * app's own errors, thrown before or between queries: a database error aborts
 * the transaction, so it still fails the whole request.
 */
function refusedSection(section: ContentBundleSection, error: unknown): WrittenSection {
  if (!(error instanceof APIError)) throw error;
  const parsed = issueListSchema.safeParse(error.details?.errors);
  const detail = parsed.success
    ? parsed.data.map(({ path, message }) => (path ? `${path}: ${message}` : message))
    : [];
  return {
    plan: {
      collection: CONTENT_BUNDLE_SECTION_COPY[section].label,
      sections: [],
      refusals:
        detail.length > 0 ? detail.map((line) => `${error.message}. ${line}`) : [error.message],
      writesNothing: true,
    },
    notices: [],
    after: async () => {},
  };
}

/** A section whose file did not parse: it writes nothing, and says why. */
function refusedPrepared(written: WrittenSection): PreparedSection {
  return { write: () => Promise.resolve(written) };
}

async function writeAll(
  tx: Tx,
  prepared: Prepared,
  removeAbsent: boolean,
  editorId: string
): Promise<{ section: ContentBundleSection; written: WrittenSection }[]> {
  const results: { section: ContentBundleSection; written: WrittenSection }[] = [];
  for (const { section, prepared: each } of prepared.sections) {
    let written: WrittenSection;
    try {
      written = await each.write(tx, removeAbsent, editorId);
    } catch (error) {
      written = refusedSection(section, error);
    }
    results.push({ section, written });
  }
  return results;
}

function toPlan(
  source: ContentBundlePlan['source'],
  results: readonly { section: ContentBundleSection; written: WrittenSection }[]
): ContentBundlePlan {
  const sections = results.map(({ section, written }) => ({
    section,
    label: CONTENT_BUNDLE_SECTION_COPY[section].label,
    plan: written.plan,
    notices: written.notices,
  }));
  return {
    source,
    sections,
    refusals: sections.flatMap(({ label, plan }) =>
      plan.refusals.map((refusal) => `${label}: ${refusal}`)
    ),
    notices: sections.flatMap(({ notices }) => notices),
    writesNothing: sections.every(({ plan }) => plan.writesNothing),
  };
}

/** Thrown to roll a preview back, carrying the plan out of the transaction. */
class PreviewRollback extends Error {
  constructor(readonly plan: ContentBundlePlan) {
    super('content bundle preview: rolled back');
  }
}

/**
 * What a bundle would do, without doing it: every chosen section written in
 * one transaction that is then rolled back. `editorId` stamps the revisions
 * the rolled-back writes make, as the apply would.
 */
export async function previewContentBundle(
  raw: unknown,
  sections: readonly ContentBundleSection[],
  removeAbsent: boolean,
  editorId: string
): Promise<ContentBundlePlan> {
  const prepared = await prepare(raw, sections);
  try {
    await executeTransaction(
      async (tx) => {
        const results = await writeAll(tx, prepared, removeAbsent, editorId);
        throw new PreviewRollback(toPlan(prepared.source, results));
      },
      { timeout: BUNDLE_TX_TIMEOUT_MS }
    );
  } catch (error) {
    if (error instanceof PreviewRollback) return error.plan;
    throw error;
  }
  // Unreachable: the transaction always throws.
  throw new Error('content bundle preview did not roll back');
}

/**
 * Apply a bundle: every chosen section in one transaction, refused whole
 * (409 `import_refused`) if any section refuses. Then each section's
 * after-commit work, one at a time; a failure there is logged and reported
 * back, and does not stop the rest, because the content has committed.
 * `audit` is what each section's own import route audits beyond the plan.
 */
export async function applyContentBundle(
  raw: unknown,
  sections: readonly ContentBundleSection[],
  removeAbsent: boolean,
  editorId: string
): Promise<
  ContentBundlePlan & {
    afterFailures: string[];
    audit: Partial<Record<ContentBundleSection, Record<string, unknown>>>;
  }
> {
  const prepared = await prepare(raw, sections);
  const results = await executeTransaction(
    async (tx) => {
      const written = await writeAll(tx, prepared, removeAbsent, editorId);
      const plan = toPlan(prepared.source, written);
      if (plan.refusals.length > 0) throw importRefused('content bundle', plan.refusals);
      return written;
    },
    { timeout: BUNDLE_TX_TIMEOUT_MS }
  );

  const afterFailures: string[] = [];
  for (const { section, written } of results) {
    try {
      await written.after();
    } catch (error) {
      const label = CONTENT_BUNDLE_SECTION_COPY[section].label;
      logger.error('Content bundle: after-commit work failed', error, { section });
      afterFailures.push(
        `${label} imported, but the work that follows it did not finish. Save any item in ${label} again to retry it.`
      );
    }
  }
  const audit: Partial<Record<ContentBundleSection, Record<string, unknown>>> = {};
  for (const { section, written } of results) {
    if (written.audit) audit[section] = written.audit;
  }
  return { ...toPlan(prepared.source, results), afterFailures, audit };
}
