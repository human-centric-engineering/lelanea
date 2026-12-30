/** What the page editor's routes accept (f-page-editor t-200). Client-safe. */

import { z } from 'zod';

import { MAX_FIELD_LENGTH } from '@/lib/app/content/page-words';

export const MAX_NOTE_LENGTH = 300;

const version = z.number().int().positive();

/** Every field, whole. Which keys a page has is checked by the page, not here. */
export const pageDraftSaveSchema = z.strictObject({
  words: z
    .record(z.string().max(80), z.string().max(MAX_FIELD_LENGTH))
    .refine((words) => Object.keys(words).length <= 100, 'Too many fields.'),
  draftVersion: version.nullable(),
});

export const pagePublishSchema = z.strictObject({
  draftVersion: version,
  revisionRead: version,
  note: z.string().trim().max(MAX_NOTE_LENGTH).optional().default(''),
});

export const pageRestoreSchema = z.strictObject({
  revision: version,
  draftVersion: version.nullable(),
});
