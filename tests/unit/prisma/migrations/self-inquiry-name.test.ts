/**
 * `20270101120000_app_self_inquiry_name` (f-introduction t-207): module 00 and
 * its stage become "Self-Inquiry" wherever they still say what we shipped.
 *
 * There is no database here, so this pins the statements: what each may touch
 * and the guard that leaves an edited row alone. The PR records the same
 * migration run on real PostgreSQL, over an edited row and an unedited one. The
 * page words it adds are pinned by `pages-seed.test.ts`.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { fallbackModuleName } from '@/lib/app/modules/definitions';
import { buildJourneySeed } from '@/lib/app/content/seed-input/journey-seed';

const sql = readFileSync(
  join(process.cwd(), 'prisma/migrations/20270101120000_app_self_inquiry_name/migration.sql'),
  'utf8'
).replace(/^--.*$/gm, '');
const renames = sql.slice(0, sql.indexOf('WITH "seed"'));

/** Each UPDATE, up to the end of its guard. */
const updates = [
  ...renames.matchAll(/UPDATE "(\w+)"\s+SET ([\s\S]*?)\s+WHERE ([\s\S]*?)(?:\n\s*RETURNING|;)/g),
].map(([, table, set, where]) => ({ table, set, where }));

describe('the rename', () => {
  it('moves only rows that still say exactly "Onboarding"', () => {
    expect(updates.map(({ table, where }) => [table, where.replace(/\s+/g, ' ')])).toEqual([
      ['app_journey_module', `"slug" = 'module_00_onboarding' AND "title" = 'Onboarding'`],
      ['app_journey_tier', `"slug" = 'onboarding' AND "label" = 'Onboarding'`],
      ['framework_module', `"slug" = 'onboarding' AND "name" = 'Onboarding'`],
      [
        'framework_slot_value',
        `"slotSlug" LIKE 'discovery\\_%' AND "reasoningNote" ~ '^The person''s own answer to discovery question [a-z0-9_-]+, written in onboarding\\.$'`,
      ],
    ]);
  });

  it('writes the history an admin’s save would, for the rows that moved', () => {
    for (const [table, field] of [
      ['app_journey_module', 'title'],
      ['app_journey_tier', 'label'],
    ]) {
      expect(updates.find((update) => update.table === table)!.set).toContain(
        `"${field}" = 'Self-Inquiry', "revision" = "revision" + 1`
      );
      expect(renames).toMatch(
        new RegExp(
          `INSERT INTO "${table}_revision"[\\s\\S]*?ARRAY\\['${field}'\\], 'seed', NULL[\\s\\S]*?FROM "moved"`
        )
      );
    }
  });

  it('never touches what a person wrote, or Lelañea’s questions', () => {
    expect(updates.find(({ table }) => table === 'framework_slot_value')!.set).toMatch(
      /^"reasoningNote" = replace\(/
    );
    expect(sql).not.toMatch(/app_question_set|app_discovery_question|app_foundational_document/);
    expect(sql).not.toMatch(/DELETE FROM|TRUNCATE|DROP|ALTER/);
  });

  it('leaves a database with the name a fresh seed gives', () => {
    const { tiers, modules } = buildJourneySeed();
    expect(modules.find(({ slug }) => slug === 'module_00_onboarding')!.title).toBe('Self-Inquiry');
    expect(tiers.find(({ slug }) => slug === 'onboarding')!.label).toBe('Self-Inquiry');
    // Daybreak names its row from this when it is first created.
    expect(fallbackModuleName('onboarding')).toBe('Self-Inquiry');
  });
});
