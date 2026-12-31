/**
 * The words each page and email owns, as a file (f-page-editor t-199): what the
 * content bundle exports and imports as its `pages` section.
 *
 * **Words only, never pages.** Which pages exist and which fields each has is
 * code (`page-definitions.ts`), so an import updates and nothing else: a page
 * or field the app does not have is refused by name, and a page the file leaves
 * out is kept as it stands. Asked to remove what the file leaves out, an import
 * needs the file to be whole, as the journey's does.
 *
 * Words that do not fit their place are refused, in the sentence the editor
 * uses (`wordProblems`), so an import cannot publish what a save could not.
 */

import { z } from 'zod';

import { ConflictError } from '@/lib/api/errors';
import { prisma } from '@/lib/db/client';
import { PAGE_DEFINITIONS, pageDefinition } from '@/lib/app/content/page-definitions';
import { parsePageWords } from '@/lib/app/content/page-store';
import {
  pageWordsSchema,
  tidyPageWords,
  wordProblems,
  type StoredWords,
} from '@/lib/app/content/page-words';
import { idsBySlug } from '@/lib/app/content/row-ids';
import {
  changedFieldsOf,
  planKeyedImport,
  type KeyedPlan,
} from '@/lib/app/content/admin/keyed-import';
import {
  type ContentImportPlan,
  parseContentFile,
  sectionsWriteNothing,
  toPlanSection,
  type Tx,
} from '@/lib/app/content/admin/shared';

/** The file: each page's words by field key, in the order the code lists pages. */
const pagesFileSchema = z
  .strictObject({
    pages: z.array(z.strictObject({ id: z.string(), words: z.record(z.string(), z.string()) })),
  })
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    file.pages.forEach((entry, index) => {
      const page = pageDefinition(entry.id);
      const path = ['pages', index];
      if (!page) {
        ctx.addIssue({ code: 'custom', path, message: `There is no page "${entry.id}".` });
        return;
      }
      if (seen.has(entry.id)) {
        ctx.addIssue({ code: 'custom', path, message: `"${page.name}" is in the file twice.` });
      }
      seen.add(entry.id);
      const words = pageWordsSchema(page).safeParse(entry.words);
      for (const issue of words.error?.issues ?? []) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, 'words', ...issue.path],
          message: issue.message,
        });
      }
    });
  });

export type PagesFile = z.infer<typeof pagesFileSchema>;

interface StoredPage {
  id: string;
  slug: string;
  words: unknown;
  revision: number;
}

/** Stored pages in the code's order. */
function inCodeOrder(rows: readonly StoredPage[]): StoredPage[] {
  return PAGE_DEFINITIONS.flatMap((page) => rows.filter((row) => row.slug === page.id));
}

export async function exportPagesFile(): Promise<PagesFile> {
  const rows = inCodeOrder(await prisma.appPage.findMany());
  if (rows.length === 0) {
    throw new ConflictError('There is nothing to export: the page words have not been seeded.', {
      reason: 'nothing_to_export',
    });
  }
  return {
    pages: rows.map((row) => {
      // In the fields' own order: JSONB does not keep the order keys were written in.
      const words = parsePageWords(row.slug, row.words);
      const fields = pageDefinition(row.slug)?.fields ?? [];
      return {
        id: row.slug,
        words: Object.fromEntries(fields.map((field) => [field.key, words[field.key]])),
      };
    }),
  };
}

export function parsePagesFile(raw: unknown): PagesFile {
  return parseContentFile(pagesFileSchema, raw, 'page words');
}

/** What a pages file would do to these rows. Pure. */
export function planPagesImport(
  file: PagesFile,
  stored: readonly StoredPage[],
  removeAbsent: boolean
): { plan: ContentImportPlan; pages: KeyedPlan<StoredWords> } {
  const pages = planKeyedImport<StoredWords, StoredWords>({
    // Tidied before the diff, so what is compared, checked and stored is one text.
    incoming: file.pages.map(({ id, words }) => {
      const page = pageDefinition(id);
      return { key: id, value: page ? tidyPageWords(page, words) : words };
    }),
    stored: inCodeOrder(stored).map((row) => ({
      key: row.slug,
      fields: parsePageWords(row.slug, row.words),
      revision: row.revision,
    })),
    diff: (before, after) => changedFieldsOf(before, after, Object.keys(after)),
    allFields: [],
    toCreate: (words) => words,
    toUpdate: (_before, words) => words,
    onAbsent: 'keep',
  });

  const refusals = pages.creates.map(
    (change) => `"${change.key}" has no row here. Run the seed or the migrations.`
  );
  for (const change of pages.updates) {
    const page = pageDefinition(change.key);
    if (!page || !change.after) continue;
    refusals.push(...wordProblems(page, change.after).map((why) => `${page.name}: ${why}`));
  }
  if (removeAbsent && pages.absentFromFile.length > 0) {
    refusals.push(
      `Pages cannot be removed, and this file leaves out: ${pages.absentFromFile.join(', ')}.`
    );
  }

  const sections = [toPlanSection('page', 'Pages, App screens and emails', pages, 'delete', true)];
  const plan: ContentImportPlan = {
    collection: 'pages',
    sections,
    refusals,
    writesNothing: sectionsWriteNothing(sections),
  };
  return { plan, pages };
}

/**
 * Plan a pages file against the rows as they stand in `tx` and, unless the plan
 * refuses or changes nothing, write it. Returns the plan either way.
 */
export async function writePagesImport(
  tx: Tx,
  file: PagesFile,
  removeAbsent: boolean,
  editorId: string
): Promise<ContentImportPlan> {
  const stored = await tx.appPage.findMany();
  const { plan, pages } = planPagesImport(file, stored, removeAbsent);
  if (plan.refusals.length > 0 || plan.writesNothing) return plan;

  const pageId = idsBySlug(stored, 'page');
  for (const change of pages.updates) {
    const words = change.after!;
    await tx.appPage.update({
      where: { id: pageId(change.key) },
      data: { words, revision: change.revision },
    });
    await tx.appPageRevision.create({
      data: {
        pageSlug: change.key,
        pageId: pageId(change.key),
        revision: change.revision,
        words,
        changedFields: change.changedFields,
        origin: 'admin',
        editorId,
      },
    });
  }
  return plan;
}
