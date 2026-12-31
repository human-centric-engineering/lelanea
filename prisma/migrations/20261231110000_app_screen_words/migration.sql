-- f-page-editor t-202: the first words of the App's screens.
--
-- WHY A MIGRATION (`.context/app/database-changes.md`): the seed writes page
-- words once, while there are none, so screens added to
-- `seed-data/drafted/lelanea_page_words.json` reach only a database that was
-- never seeded. Without these rows `GET /api/v1/app/content/screens` answers 500.
--
-- WHAT IT WRITES: the JSON below is the App screens' part of that file, pinned by
-- `tests/unit/lib/app/content/seed-input/pages-seed.test.ts`. Rows are only
-- added, each with its first revision (`origin = 'seed'`, no editor), and only
-- where the org has no row for that screen. No existing row is read for its
-- words, changed or removed.
--
-- Only an org that already has page words gets them. A fresh database has none
-- when migrations run; rows added there would make the seed think its work was
-- done and leave out the website's pages and the emails.
--
-- Data only. Apply with `npm run db:migrate:deploy`, then `npm run db:drift-check`.

SELECT set_config('app.bypass_rls', 'on', true);

WITH "seed" AS (
  SELECT "entry"->>'id' AS "slug", "entry"->'words' AS "words"
  FROM jsonb_array_elements($t202$[{"id":"app_welcome","words":{"headline":"Welcome to Lelanea.","intro":"Transcendental coaching, at your own pace.","sign_in_button":"Sign in","invitation_button":"I have an invitation","invitation_note":"Accounts are by invitation for now."}},{"id":"app_sign_in","words":{"headline":"Welcome back","intro":"Enter your email and password to sign in to your account.","button":"Sign in","forgot_password":"Forgot your password?"}},{"id":"app_conversation","words":{"empty_body":"This is where you and Lelanea talk. Say whatever is on your mind."}},{"id":"app_journey","words":{"empty_title":"Nothing is recorded here yet","empty_body":"After a conversation of substance, Lelanea writes an account of what was discussed and leaves it here for you to keep, change or discard. Nothing goes into your journey without you seeing it first."}},{"id":"app_notes","words":{"empty_title":"Lelanea has written nothing down yet","empty_body":"As you talk, anything worth remembering appears here while you are still in the conversation — with where it came from, and how sure Lelanea is of it."}},{"id":"app_resources","words":{"empty_title":"Nothing here yet","empty_body":"Lelañea’s videos, audio and articles appear here as they are added."}}]$t202$::jsonb) AS "entry"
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
