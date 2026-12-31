/**
 * `20261231100000_app_document_values_repair` finds the same values the code
 * does and fills in the same token (f-page-editor t-201). SQL cannot import the
 * code, so what the two must agree on is read out of the migration here.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { withMergeFields } from '@/lib/app/content/page-words';
import { PLACEHOLDER_PATTERN } from '@/lib/app/content/placeholders';

const sql = readFileSync(
  path.join(
    process.cwd(),
    'prisma/migrations/20261231100000_app_document_values_repair/migration.sql'
  ),
  'utf8'
);
const statements = sql.replace(/^\s*--.*$/gm, '');

describe('the document values repair', () => {
  it('finds values by the pattern the code finds them by', () => {
    const [, pattern] = /"text", '([^']+)', 'g'/.exec(statements)!;
    // The one spelling Postgres and JavaScript do not share: `]` first in a set.
    expect(pattern.replace('[^]\\n]', '[^\\]\\n]')).toBe(PLACEHOLDER_PATTERN.source);
  });

  it('puts in the field the code would', () => {
    const [, token, field] = /replace\("d"\."blocks"::text, '([^']+)', '([^']+)'\)/.exec(
      statements
    )!;
    expect(token).toBe('[First Name]');
    expect(withMergeFields(token)).toBe(field);
  });

  it('sets only the words, the list and the revision, and never the version', () => {
    const [, set] = /SET([\s\S]+?)FROM "wrong"/.exec(statements)!;
    expect([...set.matchAll(/^\s{4}"(\w+)" = /gm)].map((match) => match[1])).toEqual([
      'blocks',
      'placeholders',
      'revision',
      'updatedAt',
    ]);
  });
});
