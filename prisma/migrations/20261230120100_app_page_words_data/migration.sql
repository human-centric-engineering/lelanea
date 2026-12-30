-- f-page-editor t-199: the first words of every page and email, written into the
-- tables `20261230120000_app_page_words` created.
--
-- WHY A MIGRATION (`.context/app/database-changes.md`): from t-199 the home page,
-- the data page and both emails read `app_page`, and production migrates before
-- every start but seeds only when asked. A database without these rows would
-- answer 500 on the home page.
--
-- WHAT IT WRITES is what the seed writes: the JSON below is the `pages` of
-- `seed-data/drafted/lelanea_page_words.json`, pinned by
-- `tests/unit/lib/app/content/seed-input/pages-seed.test.ts`. These are the
-- words the pages FIRST showed, not today's: the home page cards return to their
-- original short text (owner ruling, 30 December 2026), after a rewrite of the
-- welcome statement had grown one of them to five paragraphs.
--
-- One set per org that holds the documents, and only while that org has no
-- pages. Revision 1, `origin = 'seed'`, no editor: the operator wrote it.
-- Data only. Apply with `npm run db:migrate:deploy`, then `npm run db:drift-check`.

SELECT set_config('app.bypass_rls', 'on', true);

WITH "seed" AS (
  SELECT "entry"->>'id' AS "slug", "entry"->'words' AS "words"
  FROM jsonb_array_elements($t199$[{"id":"home","words":{"strapline":"transcendental coaching, at your own pace","headline":"Lelanea was created as an invitation into conscious living.","intro":"Its purpose is not simply to help individuals improve themselves, but to support them in remembering who they are beneath conditioning, inherited beliefs, unconscious patterns, and the countless identities accumulated throughout life.","quote":"Transformation is not viewed as becoming someone new. It is the continual remembrance of who we have always been.","card1_title":"An invitation","card1_body":"This is not simply an app.\n\nIt is an invitation.\n\nAn invitation to explore the relationship you have with yourself, your consciousness, and the magnificent intelligence that has always existed beneath the noise of the human experience.","card2_title":"A guide who walks beside you","card2_body":"My role is not to tell you who you are.\n\nIt is to walk beside you as you begin to remember you.\n\nTo offer perspectives.\n\nPractices.\n\nQuestions.\n\nAncient wisdom.\n\nModern understanding.\n\nAnd experiences that invite you into deeper awareness of your own truth.\n\nThere is nothing you are required to believe.","card3_title":"Coaching, not healthcare","card3_body":"Lelanea was created with deep respect for both contemplative wisdom and modern healthcare.\n\nThe intention of this app is not to replace licensed professionals, but to provide accessible transcendental coaching, reflective education, and contemplative practices that may complement an individual’s broader journey of personal growth and wellbeing.","search_title":"Lelanea — an invitation into conscious living","search_description":"Its purpose is not simply to help individuals improve themselves, but to support them in remembering who they are beneath conditioning, inherited beliefs, unconscious patterns, and the countless identities accumulated throughout life."}},{"id":"data","words":{"headline":"Your work stays yours.","intro":"You can see everything the app holds, take a copy of it at any time, and delete any part of it.","promise1_title":"See what is held","promise1_body":"Your chat history, the profile built from it, and which messages each conclusion came from, with the date and a confidence level.","promise2_title":"Delete any part of it","promise2_body":"A single message, a session, a module's worth, or your whole account. Deleting a message also removes anything derived from it.","promise3_title":"Export a full copy","promise3_body":"A readable file containing everything held about you, available whether or not you have an active subscription.","search_description":"An honest account of what Lelanea is, what it is not, and how your words are handled."}},{"id":"welcome_email","words":{"greeting":"Welcome, {{first_name}}.\n\nI am so incredibly grateful you’re here.\n\nWhether you realize it or not, something within you has called you to this moment.\n\nPerhaps it arrived as curiosity, a longing for something more, a desire for a great shift to occur, or even from frustration that this human experience isn’t in alignment with what you internally know is possible. We all know that little whisper inside of us that says, “this can’t possibly be it. There has to be more to this life.”\n\nWhatever it is that brought you here, you listened.\n\nAnd that matters.\n\nWelcome to Lelanea.","next_steps":"Your account is ready. The first time you open Lelanea you will be asked to read what it is and what it is not, and to agree to the terms — and then the conversation begins.","button":"Begin"}},{"id":"waitlist_email","words":{"message":"This is not simply an app.\n\nIt is an invitation.\n\nAn invitation to explore the relationship you have with yourself, your consciousness, and the magnificent intelligence that has always existed beneath the noise of the human experience.","what_next":"That is what you have asked to be part of. We will write to this address when Lelanea opens. We do not have a date yet, and we would rather say so than invent one.\n\nUntil then, this is the only email you will get from us."}}]$t199$::jsonb) AS "entry"
), "written" AS (
  INSERT INTO "app_page" ("id", "slug", "words", "revision", "createdAt", "updatedAt", "orgId")
  SELECT
    'c' || replace(gen_random_uuid()::text, '-', ''),
    "seed"."slug", "seed"."words", 1, now(), now(), "holder"."orgId"
  FROM "seed"
  CROSS JOIN (SELECT DISTINCT "orgId" FROM "app_document_collection") AS "holder"
  WHERE NOT EXISTS (SELECT 1 FROM "app_page" AS "p" WHERE "p"."orgId" = "holder"."orgId")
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
