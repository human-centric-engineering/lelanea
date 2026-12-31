/**
 * The words each page and email owns, written once (f-page-editor t-199).
 *
 * Fills `app_page` and each page's revision 1 from
 * `seed-data/drafted/lelanea_page_words.json`. Operator-owned (`fp4`): if any
 * page exists it writes nothing, so an edit survives every later seed.
 *
 * A database that already held the documents got the same rows from
 * `20261230120100_app_page_words_data`, which is what reaches preview and
 * production. This unit is how a fresh one gets them.
 */

import type { SeedUnit } from '@/prisma/runner';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';
import { seedPageWords } from '@/lib/app/content/page-store';

const unit: SeedUnit = {
  name: 'app-lelanea/027-page-words',
  async run({ prisma, logger }) {
    const result = await seedPageWords(buildPagesSeed(), prisma);
    logger.info(
      result.status === 'skipped'
        ? `⏭  Page words already in the database (${result.pages} pages); left as they are`
        : `📄 Seeded the words of ${result.pages} pages, each at revision 1`
    );
  },
};

export default unit;
