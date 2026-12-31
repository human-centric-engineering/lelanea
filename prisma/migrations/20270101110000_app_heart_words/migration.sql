-- f-introduction t-206: the first words of the Heart Behind Lelanea, the page a
-- new member meets after the Invitation. Its card titles also name the four
-- pieces in the resources drawer and at `/app/read/<id>`.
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
-- removed, and none of the documents the page opens is touched.
--
-- Only an org that already has page words gets it. An org with none is left to
-- the seed, which writes only while there are no pages: a lone row here would
-- make it leave out every other page.
--
-- Data only. What a member has already been shown is read from the records they
-- have, so nothing of theirs is changed here. Apply with
-- `npm run db:migrate:deploy`, then `npm run db:drift-check`.

SELECT set_config('app.bypass_rls', 'on', true);

WITH "seed" AS (
  SELECT "entry"->>'id' AS "slug", "entry"->'words' AS "words"
  FROM jsonb_array_elements($t206$[{"id":"heart","words":{"eyebrow":"The Foundations","headline":"The Heart Behind Lelanea","tagline":"Every creation begins with an intention.","intro":"Explore the philosophy, people, and wisdom that have shaped this experience.","intention_title":"The Intention","intention_line":"The understanding from which Lelanea emerged.","mission_title":"The Mission","mission_line":"What we aspire to cultivate.","guide_title":"Meet Your Guide","guide_line":"The experiences and work behind Lelanea.","lineage_title":"The Lineage of Lelanea","lineage_line":"The wisdom that informs our exploration.","disclaimer_link":"Disclaimer","terms_link":"Terms of use","button":"Begin your self-exploration","resources_note":"These readings are always available to you in Resources.","close_piece":"Back"}}]$t206$::jsonb) AS "entry"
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
