-- f-page-editor t-201: documents whose fill-in values were typed wrong.
--
-- Two faults the old editor let through, both seen in December 2026:
--
-- 1. `placeholders` was typed into a box, separated by commas, so
--    `[Month Day, Year]` was stored as `[Month Day` and `Year]`. The code now
--    works the list out from the words (`document-words.ts`); this does the same
--    for a row whose stored list does not match its words.
-- 2. `[First Name]` was typed in the words, where only `{{first_name}}` is ever
--    filled in, so readers saw the brackets.
--
-- WHY A MIGRATION (`.context/app/database-changes.md`): these are rows people
-- have edited, which no seed rewrites.
--
-- WHAT IT TOUCHES: a document with either fault, whichever document it is. In
-- the blocks it replaces that one token, in place, and nothing else: Lelañea's
-- words are otherwise left as they are, to the character. Blank lines inside a
-- block are not touched either; they are shown as paragraphs by the code that
-- reads them. A document with neither fault gets no write and no revision, and
-- so does a fresh database, which has no rows yet.
--
-- THE VERSION STAYS. Nobody is asked to agree again: a list no reader sees is
-- not a change to what they agreed to.
--
-- Each repaired document gets a revision holding it whole, with `origin =
-- 'seed'` and no editor, which the admin shows as an update to Lelanea. Earlier
-- revisions keep what they said.
--
-- Pinned to the code by
-- `tests/unit/prisma/migrations/document-values-repair.test.ts`.
-- Data only. Apply with `npm run db:migrate:deploy`, then `npm run db:drift-check`.

SELECT set_config('app.bypass_rls', 'on', true);

WITH "filled" AS (
  SELECT
    "d"."id",
    "d"."blocks"::jsonb AS "before",
    replace("d"."blocks"::text, '[First Name]', '{{first_name}}')::jsonb AS "blocks"
  FROM "app_foundational_document" AS "d"
), "found" AS (
  -- Every value in the words, in the order it first appears.
  SELECT "id", array_agg("value" ORDER BY "block", "line", "nth") AS "placeholders"
  FROM (
    SELECT DISTINCT ON ("f"."id", "m"."match"[1])
      "f"."id", "m"."match"[1] AS "value", "b"."block", "t"."line", "m"."nth"
    FROM "filled" AS "f"
    CROSS JOIN LATERAL jsonb_array_elements("f"."blocks") WITH ORDINALITY AS "b"("body", "block")
    CROSS JOIN LATERAL jsonb_array_elements_text(
      CASE WHEN "b"."body"->>'type' = 'list'
        THEN "b"."body"->'items'
        ELSE jsonb_build_array("b"."body"->'text')
      END
    ) WITH ORDINALITY AS "t"("text", "line")
    CROSS JOIN LATERAL regexp_matches(
      "t"."text", '\{\{[a-z0-9_]+\}\}|\[[^]\n]+\]', 'g'
    ) WITH ORDINALITY AS "m"("match", "nth")
    ORDER BY "f"."id", "m"."match"[1], "b"."block", "t"."line", "m"."nth"
  ) AS "first"
  GROUP BY "id"
), "wrong" AS (
  SELECT
    "d"."id",
    "f"."blocks",
    COALESCE("found"."placeholders", ARRAY[]::text[]) AS "placeholders",
    -- The same values in another order are not a fault.
    ARRAY(SELECT unnest("d"."placeholders") ORDER BY 1)
      IS DISTINCT FROM
      ARRAY(SELECT unnest(COALESCE("found"."placeholders", ARRAY[]::text[])) ORDER BY 1)
      AS "list_wrong",
    "f"."blocks" IS DISTINCT FROM "f"."before" AS "words_wrong"
  FROM "app_foundational_document" AS "d"
  JOIN "filled" AS "f" ON "f"."id" = "d"."id"
  LEFT JOIN "found" ON "found"."id" = "d"."id"
), "repaired" AS (
  UPDATE "app_foundational_document" AS "d"
  SET
    "blocks" = "w"."blocks",
    "placeholders" = CASE WHEN "w"."list_wrong" THEN "w"."placeholders" ELSE "d"."placeholders" END,
    "revision" = "d"."revision" + 1,
    "updatedAt" = now()
  FROM "wrong" AS "w"
  WHERE "w"."id" = "d"."id"
    AND ("w"."list_wrong" OR "w"."words_wrong")
  RETURNING "d".*, "w"."list_wrong", "w"."words_wrong"
)
INSERT INTO "app_foundational_document_revision" (
  "id", "documentSlug", "documentId", "revision", "position", "title", "subtitle", "category",
  "surface", "requiresAcknowledgement", "placeholders", "renderStyle", "renderNote", "blocks",
  "version", "locale", "changedFields", "origin", "editorId", "changedAt", "orgId"
)
SELECT
  'c' || replace(gen_random_uuid()::text, '-', ''),
  "slug", "id", "revision", "position", "title", "subtitle", "category",
  "surface", "requiresAcknowledgement", "placeholders", "renderStyle", "renderNote", "blocks",
  "version", "locale",
  array_remove(ARRAY[
    CASE WHEN "list_wrong" THEN 'placeholders' END,
    CASE WHEN "words_wrong" THEN 'blocks' END
  ], NULL),
  'seed', NULL, now(), "orgId"
FROM "repaired";
