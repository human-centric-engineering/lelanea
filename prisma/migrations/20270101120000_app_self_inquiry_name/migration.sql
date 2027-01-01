-- f-introduction t-207: members meet "Self-Inquiry", not "Onboarding", and the
-- Self-Inquiry screen gets its first words.
--
-- WHY A MIGRATION (`.context/app/database-changes.md`): the journey's rows and the
-- page words are written once by the seed and belong to admins after that, so an
-- edit to `content/` or `seed-data/` reaches only a database never seeded.
--
-- 1. THE NAME. Each copy moves only where it still says exactly what we shipped,
--    so a name an admin has chosen stays:
--      - the module's title and its stage's label, each with the revision its
--        history needs (`origin = 'seed'`, no editor), as the admin's save writes;
--      - Daybreak's module row, which takes our name only when it is created;
--      - our own sentence on each stored answer saying where it was written,
--        which the person reads in Lelanea's notes. Their words are not touched,
--        and a note they removed no longer has the sentence, so it is left.
--    Older revisions keep the old name: they say what the row said then. The
--    published map holds only keys. The slugs and ids (`onboarding`,
--    `module_00_onboarding`) and the address made from them do not change.
--
-- 2. THE WORDS. The JSON below is the `self_inquiry` entry of
--    `seed-data/drafted/lelanea_page_words.json`, pinned by
--    `tests/unit/lib/app/content/seed-input/pages-seed.test.ts`. It is added as
--    `20270101100000_app_invitation_words` adds the Invitation: only where missing,
--    and only for an org that already has page words, because the seed writes only
--    while there are none. Lelañea's questions and preamble are not touched.
--
-- Data only. Apply with `npm run db:migrate:deploy`, then `npm run db:drift-check`.

SELECT set_config('app.bypass_rls', 'on', true);

WITH "moved" AS (
  UPDATE "app_journey_module"
  SET "title" = 'Self-Inquiry', "revision" = "revision" + 1, "updatedAt" = now()
  WHERE "slug" = 'module_00_onboarding' AND "title" = 'Onboarding'
  RETURNING *
)
INSERT INTO "app_journey_module_revision" (
  "id", "moduleId", "moduleSlug", "revision", "displayNumber", "title", "subtitle", "chartTitle",
  "phases", "phaseTiers", "produces", "changedFields", "origin", "editorId", "changedAt", "orgId"
)
SELECT
  gen_random_uuid()::text, "id", "slug", "revision", "displayNumber", "title", "subtitle", "chartTitle",
  "phases", "phaseTiers", "produces", ARRAY['title'], 'seed', NULL, now(), "orgId"
FROM "moved";

WITH "moved" AS (
  UPDATE "app_journey_tier"
  SET "label" = 'Self-Inquiry', "revision" = "revision" + 1, "updatedAt" = now()
  WHERE "slug" = 'onboarding' AND "label" = 'Onboarding'
  RETURNING *
)
INSERT INTO "app_journey_tier_revision" (
  "id", "tierId", "tierSlug", "revision", "label", "intent", "changedFields", "origin", "editorId", "changedAt", "orgId"
)
SELECT
  gen_random_uuid()::text, "id", "slug", "revision", "label", "intent", ARRAY['label'], 'seed', NULL, now(), "orgId"
FROM "moved";

UPDATE "framework_module"
SET "name" = 'Self-Inquiry', "updatedAt" = now()
WHERE "slug" = 'onboarding' AND "name" = 'Onboarding';

UPDATE "framework_slot_value"
SET "reasoningNote" = replace("reasoningNote", ', written in onboarding.', ', written in Self-Inquiry.')
WHERE "slotSlug" LIKE 'discovery\_%'
  AND "reasoningNote" ~ '^The person''s own answer to discovery question [a-z0-9_-]+, written in onboarding\.$';

WITH "seed" AS (
  SELECT "entry"->>'id' AS "slug", "entry"->'words' AS "words"
  FROM jsonb_array_elements($t207$[{"id":"self_inquiry","words":{"eyebrow":"Turning our attention inward","headline":"The Beginning of Self-Inquiry","opening_question":"Where are you in your understanding of yourself?","return_note":"You can return to your reflections at any time.","privacy":"Lelanea, the AI you talk with here, reads your answers so that it can speak with you about them. They are kept until you remove them or delete your account.\n\nWhat you write is saved as you go. Until you save it as your answer, only you can see it, and Lelanea does not read it. You can change an answer at any time, and the earlier versions are kept with it. An administrator can reveal your answers, and a record is made each time.\n\nYour conversations with Lelanea are private unless you choose to share them. Lelanea may quote your answers when you talk together, and an AI provider processes what is said.","section_name":"Self-inquiry","reflection_label":"Your reflection","placeholder":"Begin wherever you are…","no_length":"There is no required length.","button":"Save and continue","return_later":"Save and return later","back":"Back","skip":"Skip for now"}}]$t207$::jsonb) AS "entry"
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
