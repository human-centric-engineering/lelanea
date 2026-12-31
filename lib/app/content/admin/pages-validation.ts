/**
 * What the page editor's routes accept (f-page-editor t-200). The document
 * editor's name a draft and restore a version the same way. Client-safe.
 */

import { z } from 'zod';

import { MAX_FIELD_LENGTH } from '@/lib/app/content/page-words';

export const MAX_NOTE_LENGTH = 300;

const version = z.number().int().positive();

/** The draft a request read. Its version alone would match a later draft's. */
export const draftRefSchema = z.strictObject({ id: z.string().min(1).max(64), version });

/** Every field, whole. Which keys a page has is checked by the page, not here. */
export const pageDraftSaveSchema = z.strictObject({
  words: z
    .record(z.string().max(80), z.string().max(MAX_FIELD_LENGTH))
    .refine((words) => Object.keys(words).length <= 100, 'Too many fields.'),
  draft: draftRefSchema.nullable(),
  revisionRead: version,
});

export const pagePublishSchema = z.strictObject({
  draft: draftRefSchema,
  revisionRead: version,
  note: z.string().trim().max(MAX_NOTE_LENGTH).optional().default(''),
});

export const draftRestoreSchema = z.strictObject({
  revision: version,
  draft: draftRefSchema.nullable(),
});
