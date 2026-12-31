-- f-introduction t-205: the first words of the Invitation, a new member's first
-- screen.
--
-- WHY A MIGRATION (`.context/app/database-changes.md`): the seed writes page
-- words once, while there are none, so a page added to
-- `seed-data/drafted/lelanea_page_words.json` reaches only a database that was
-- never seeded. Without this row the introduction cannot be shown.
--
-- WHAT IT WRITES: the JSON below is that file's entry, pinned by
-- `tests/unit/lib/app/content/seed-input/pages-seed.test.ts`. One row is added,
-- with its first revision (`origin = 'seed'`, no editor), and only where the org
-- has none for this page. No existing row is read for its words, changed or
-- removed, and the welcome statement (`app_foundational_document`) is not
-- touched.
--
-- Only an org that already has page words gets it. On an empty database those
-- were written by `20261230120100_app_page_words_data` moments before, so it has
-- them. An org with none is left to the seed, which writes only while there are
-- no pages: a lone row here would make it leave out every other page.
--
-- Data only. Apply with `npm run db:migrate:deploy`, then `npm run db:drift-check`.

SELECT set_config('app.bypass_rls', 'on', true);

WITH "seed" AS (
  SELECT "entry"->>'id' AS "slug", "entry"->'words' AS "words"
  FROM jsonb_array_elements($t205$[{"id":"invitation","words":{"headline":"The Invitation","welcome":"Welcome, {{first_name}}","intro":"Something within you has called you to this moment.","player_title":"A personal welcome","narrator":"Narrated by Lelañea","read_instead":"Prefer to read? View the welcome statement","close_statement":"Close the welcome statement","player_failed":"The audio could not be played. Press play to try again, or read the welcome statement below.","button":"Begin your exploration","pace":"Move at your own pace."}}]$t205$::jsonb) AS "entry"
), "written" AS (
  INSERT INTO "app_page" ("id", "slug", "words", "revision", "createdAt", "updatedAt", "orgId")
  SELECT
    'c' || replace(gen_random_uuid()::text, '-', ''),
    "seed"."slug", "seed"."words", 1, now(), now(), "holder"."orgId"
  FROM "seed"
  CROSS JOIN (SELECT DISTINCT "orgId" FROM "app_page") AS "holder"
  WHERE NOT EXISTS (
    SELECT 1 FROM "app_page" AS "p"
    WHERE "p"."orgId" = "holder"."orgId" AND "p"."slug" = "seed"."slug"
  )
  RETURNING "id", "slug", "words", "orgId"
)
INSERT INTO "app_page_revision" (
  "id", "pageSlug", "pageId", "revision", "words", "changedFields", "origin", "editorId", "changedAt", "orgId"
)
SELECT
  'c' || replace(gen_random_uuid()::text, '-', ''),
  "slug", "id", 1, "words",
  ARRAY(SELECT jsonb_object_keys("words")), 'seed', NULL, now(), "orgId"
FROM "written";
