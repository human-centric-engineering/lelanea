-- f-page-editor t-200: the welcome email greets people in Lelañea's current words.
--
-- Lelañea rewrote the welcome statement (`the_initiation`) on 9 December 2026.
-- Until t-199 the welcome email was cut from that document, so it said the
-- rewrite. `20261230120100_app_page_words_data` gave the email words of its own
-- and started them from the passage as it was BEFORE the rewrite, which undoes
-- it. This moves the greeting to the statement's `welcome` passage as it stands,
-- exactly as written, one paragraph per block.
--
-- WHY A MIGRATION (`.context/app/database-changes.md`): the seed writes pages
-- once, so editing `seed-data/drafted/lelanea_page_words.json` reaches only a
-- database that was never seeded.
--
-- WHAT IT MOVES: the `welcome_email` row, only while it is still at revision 1
-- and still has the old greeting. A row anyone has edited is left alone, and so
-- is a fresh database, which has no rows yet. The first version stays in the
-- history; the new one is recorded beside it. `origin = 'seed'`, no editor.
--
-- No document is read or changed. The home page cards and the waitlist email
-- keep their original short text (owner ruling, 30 December 2026).
--
-- Pinned to the seed by `tests/unit/lib/app/content/seed-input/pages-seed.test.ts`.
-- Data only. Apply with `npm run db:migrate:deploy`, then `npm run db:drift-check`.

SELECT set_config('app.bypass_rls', 'on', true);

WITH "greeting" AS (
  SELECT
    $before$Welcome, {{first_name}}.

I am so incredibly grateful you’re here.

Whether you realize it or not, something within you has called you to this moment.

Perhaps it arrived as curiosity, a longing for something more, a desire for a great shift to occur, or even from frustration that this human experience isn’t in alignment with what you internally know is possible. We all know that little whisper inside of us that says, “this can’t possibly be it. There has to be more to this life.”

Whatever it is that brought you here, you listened.

And that matters.

Welcome to Lelanea.$before$ AS "before",
    $after$Welcome, {{first_name}}.

I am so incredibly grateful you’re here. Whether you realize it or not, something within you has called you to this moment.

Perhaps it arrived as curiosity, a longing for something more, a desire for a great shift to occur, or even from frustration that this human experience isn’t in alignment with what you internally know is possible.

We all know that little whisper inside of us that says, “This can’t possibly be it. There has to be more to this life.”

Whatever it is that brought you here, you listened. And that matters.

Welcome to a deeper exploration of Self.$after$ AS "after"
), "moved" AS (
  UPDATE "app_page" AS "p"
  SET
    "words" = jsonb_set("p"."words", '{greeting}', to_jsonb("greeting"."after")),
    "revision" = 2,
    "updatedAt" = now()
  FROM "greeting"
  WHERE "p"."slug" = 'welcome_email'
    AND "p"."revision" = 1
    AND "p"."words"->>'greeting' = "greeting"."before"
  RETURNING "p"."id", "p"."slug", "p"."words", "p"."orgId"
)
INSERT INTO "app_page_revision" (
  "id", "pageSlug", "pageId", "revision", "words", "changedFields", "origin", "note", "editorId", "changedAt", "orgId"
)
SELECT
  'c' || replace(gen_random_uuid()::text, '-', ''),
  "slug", "id", 2, "words",
  ARRAY['greeting'], 'seed', 'The welcome statement as rewritten on 9 December 2026.', NULL, now(), "orgId"
FROM "moved";
