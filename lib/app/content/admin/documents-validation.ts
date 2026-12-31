/** What the document editor's routes accept (f-page-editor t-201). Client-safe. */

import { z } from 'zod';

import { documentWordsSchema } from '@/lib/app/content/admin/document-draft';
import { draftRefSchema } from '@/lib/app/content/admin/pages-validation';

const revision = z.number().int().positive();

export const documentDraftSaveSchema = z.strictObject({
  words: documentWordsSchema,
  draft: draftRefSchema.nullable(),
  revisionRead: revision,
});

export const documentPublishSchema = z.strictObject({
  draft: draftRefSchema,
  revisionRead: revision,
  /** The box is ticked: everyone will be asked to agree again. */
  askAgain: z.boolean().optional().default(false),
});
