/**
 * Seed 027 (f-page-editor t-199): fills a fresh database, and a second run
 * leaves an edited page alone.
 *
 * @see prisma/seeds/app-lelanea/027-page-words.ts
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';

import { createContentDbFake, type ContentDbFake } from '@/tests/helpers/app/content-db-fake';

vi.mock('@/lib/db/client', () => ({ prisma: {} }));

import { logger } from '@/lib/logging';
import { PAGE_DEFINITIONS } from '@/lib/app/content/page-definitions';
import unit from '@/prisma/seeds/app-lelanea/027-page-words';

let db: ContentDbFake;
const run = () => unit.run({ prisma: db.client as unknown as PrismaClient, logger });

beforeEach(() => {
  db = createContentDbFake();
});

describe('027-page-words', () => {
  it('writes every page the app has, each with its first revision', async () => {
    await run();

    expect(db.rows('appPage').map((row) => row.slug)).toEqual(
      PAGE_DEFINITIONS.map((page) => page.id)
    );
    expect(db.rows('appPageRevision')).toHaveLength(PAGE_DEFINITIONS.length);
  });

  it('writes nothing on a second run', async () => {
    await run();
    const before = db.fingerprint();
    await run();
    expect(db.fingerprint()).toBe(before);
  });
});
