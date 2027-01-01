# Authored Content — `content/`, `lib/app/content`, `/api/v1/app/content`

Lelañea Fulton's words, and the data drafted from them: **seeded into the
database, served from it through the versioned API, and never paraphrased in the
build.**

**Two folders, and the difference is whose words they are.**

- **`content/`** holds her six transcribed files and nothing else: the
  foundational documents, the module structure, the discovery questions, the
  Values module, the value exploration framework and the value explorations.
  They are unchanged since their first commit (`2953c053`), and the build never
  edits them. Their `reviewNotes` are for her to rule on.
- **`seed-data/drafted/`** holds the six files drafted _for_ her
  and not by her: the voice fingerprint core, the voice overlays, the golden
  set, the crisis resources, the slot taxonomy and the resources library. Each
  carries a `provenance` block saying so and naming who has yet to sign it off.
  That block is **served**, not withheld, so a drafted file can never pass as
  her words. See [`voice.md`](./voice.md).

## Both folders are seed input, and nothing at runtime reads them

**§22, owner ruling 2026-09-21.** `content/` and `seed-data/drafted/` are seed
and reference data for building the app and informing agents. They are never
content the running app refers to. The seeds project them into the database
once; the admin surfaces are how they change after that; every surface reads the
database. That is what lets one of her words change without a deploy, and it is
the pipeline a native client will share.

**Since t-89 that is enforced rather than intended**, by two checks that cover
different halves:

| Check                                                     | Catches                                                                                | Misses                                                                              |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `contentJsonImportBoundary` (`lib/app/eslint.config.mjs`) | a file importing the JSON directly, in any of the four import spellings                | that a _permitted_ module is reachable from a page — ESLint sees one file at a time |
| `tests/unit/lib/app/content/runtime-import-graph.test.ts` | any import path from `app/`, `components/` or `lib/` into a file or into `seed-input/` | an import written but not yet committed to a file it can resolve                    |

**The lint rule alone was not enough, and the record says how.** It permitted
the whole of `lib/app/content/**`, so `index.ts` importing the voice fingerprint
and the golden set passed — while 347 import paths reached that barrel,
including `components/app/content/authored-document.tsx`, a client component
asking for `findPlaceholders`. Both drafted files shipped to the browser.
`lib/app/slots/definitions-admin.ts` had the same shape: it imported the
taxonomy _schema_ from the module that parses the taxonomy _file_, putting 60KB
of JSON behind six admin routes.

**So every module that reads a file lives in `lib/app/content/seed-input/`**,
and no runtime module may import that folder at all — not even a type. A type
import is erased and costs no bytes, but "does not name `seed-input/`" is a rule
you can grep and apply by eye, and "may name it, but only after the word `type`,
and only if no value specifier rides along" is not.

Two places may read a file: `lib/app/content/seed-input/**` and `tests/**` (a
test ships in no build). **A seed unit is not one of them** — it reads through
its `seed-input/` builder, which is where the Zod schema runs, so a seed that
imported the JSON itself would write rows nothing had validated. t-89 briefly
put `prisma/seeds/**` on the list; the entry is gone.

| Collection                                | Read at runtime through                                                      | Seeded from `seed-input/` | Since |
| ----------------------------------------- | ---------------------------------------------------------------------------- | ------------------------- | ----- |
| Foundational documents                    | `document-store.ts`                                                          | `foundational-seed.ts`    | t-86  |
| Journey structure                         | `journey-store.ts`                                                           | `journey-seed.ts`         | t-87  |
| Discovery questions                       | `question-store.ts`                                                          | `question-seed.ts`        | t-87  |
| Resource library                          | `resource-store.ts`                                                          | `resources-seed.ts`       | t-87  |
| Voice overlays                            | `voice-overlay-store.ts`                                                     | `voice-overlay-seed.ts`   | t-88  |
| Golden set pointer                        | `golden-set-store.ts`                                                        | `golden-set-seed.ts`      | t-88  |
| Voice fingerprint core                    | _no table yet_ — seed 003 reconciles it onto the agent profile every run     | `voice-fingerprint.ts`    | —     |
| Crisis resources                          | `lib/app/safety/resources-store.ts` (`app_crisis_copy`, `app_crisis_region`) | `crisis-resources.ts`     | t-88  |
| Slot taxonomy                             | `lib/app/slots/taxonomy-store.ts` (`app_slot_definition`)                    | `slot-taxonomy.ts`        | t-70  |
| Values, reference framework, explorations | _not served_                                                                 | `values.ts`               | —     |

**Locations:** `content/*.json` (her words) ·
`seed-data/drafted/*.json` (drafted seed data) ·
`lib/app/content/seed-input/` (the file readers — seeds only) ·
`lib/app/content/` (schemas, `*-view.ts` shapes, `*-store.ts` reads) ·
`app/api/v1/app/content/` (the HTTP surface) · `components/app/content/` (the
renderer)

## Anti-patterns

**Do not import `content/*.json` or `seed-data/drafted/*.json`.** The ESLint
rule fails any static import, dynamic `import()`, or re-export of either from
outside the two permitted folders. A re-export is the worst of the three — it
hands the unvalidated JSON to every consumer of the re-exporting module, not
just one file. Read the collection from its `*-store.ts`.

**Do not import anything from `lib/app/content/seed-input/`, type or value.**
The graph test fails on the path, naming it. If you want a shape a seed builds
— `FoundationalSeed`, `JourneySeed`, `GoldenSetSeed` and the rest — it is
declared in the `*-view.ts` module beside the store that reads those rows back,
and the seed module re-exports it from there.

**Do not put a schema in a module that imports the file it validates.** That is
the `definitions-admin.ts` bug verbatim: the admin routes wanted
`slotTaxonomyFileSchema`, got `lelanea_slot_taxonomy.json` with it, and nothing
said so. A schema is runtime code; the parse of a bundled file is seed input.
`lib/app/slots/taxonomy-file.ts` and
`lib/app/content/seed-input/slot-taxonomy.ts` are the split.

**Do not retype the copy into a component.** If a page needs the mission
statement, it calls `requireDocument('the_mission')` from
`@/lib/app/content/sections` (or `getFoundationalDocument` from
`@/lib/app/content/document-store`), and a native client fetches
`/api/v1/app/content/documents/the_mission`. The moment a string is pasted into
JSX it stops tracking the source.

**Do not select a passage by position, heading text or pattern.** Name its
section key (see [Selecting part of a document](#selecting-part-of-a-document)).
Paragraph indexes shift silently when an admin inserts a block. Heading text
changes when a heading is reworded. A regex over her prose is composition logic
a native client would have to copy. All three were in the tree before t-86.

**Do not merge the welcome statement's paragraphs into flowing prose.**
`the_initiation` carries `renderStyle: 'cadence'` and a `renderNote` saying so.
Its single-sentence paragraphs are an authored beat, not an accident of
transcription.

**Do not loosen a schema to make a file parse.** Every object is a
`strictObject`, so an unknown key is a hard failure — that is the mechanism, not
an obstacle. If authored content genuinely gained a field, add it to the schema
deliberately.

## Her foundational documents: the database

Since t-86 the seven documents live in three `app_` tables, and the file is only
what seeds them.

| Table                                | Holds                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| `app_document_collection`            | one row: the collection's name, title, version and locale                                |
| `app_foundational_document`          | each document as served: metadata, `blocks` (JSONB), `version`, `locale`, `revision`     |
| `app_foundational_document_revision` | a full snapshot per revision, `origin: seed \| admin`, `editorId` (`ON DELETE SET NULL`) |

**A row's `id` is generated; its authored id is its `slug`** (t-113), unique per
org, so two orgs can each hold a `the_mission`. Every content table works this
way, and a child keeps its parent's name beside the generated link
(`collectionSlug` beside `collectionId`). Only the Prisma layer sees it: the
services, the API and the file still say `id`. See the Tenancy section of
[`database-changes.md`](./database-changes.md#tenancy-every-table-belongs-to-an-org).

**One service writes and reads them:** `lib/app/content/document-store.ts`. Pages,
the gate, both emails, the waitlist's locale fallback and the API all call it.
The knowledge-base mirror (t-90, [below](#her-words-in-the-knowledge-base-the-mirror))
and the admin editor (t-91, [below](#editing-her-content-in-the-admin)) attach to it, not to the tables.

| Function (`document-store.ts`)    | Returns                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `listFoundationalDocuments()`     | the index in reading order, no blocks                                                     |
| `getFoundationalDocument(id)`     | one document with its keyed blocks, or `null` for an unknown id (the caller owns the 404) |
| `getFoundationalCollectionMeta()` | collection id, title, version, locale                                                     |
| `seedFoundationalDocuments(seed)` | writes collection, documents and each v1 revision — **once**                              |

All async. Reads go straight to the database on every request, with no cache, so
an admin edit reaches every client on its next request. An unseeded database
throws `ContentNotSeededError` rather than answering an empty list, and there is
**no fallback to the file**. The pages that read them export
`dynamic = 'force-dynamic'`, so a build never freezes the words or needs a
database.

**They are not re-exported from `@/lib/app/content`**, only their types are.
That module is imported by code that must stay free of the database, such as the
voice fingerprint, whose test walks its import closure.

**Validated on the way out.** `document-view.ts` projects a row into the served
shape and parses `blocks` against `storedDocumentBlocksSchema` on every read. A
row that fails throws. The same schema guards every write.

**Two versions per document.** `version` is the label a person acknowledges,
and the gate requires it (see [`gateway.md`](./gateway.md)). `revision` counts
writes. The seed gives every document the collection's `1.1`, so the move
re-gated nobody.

**Every environment gets the rows from a migration**,
`20260927100100_app_foundational_documents_data`, because production migrates on
every start and seeds only when asked ([`database-changes.md`](./database-changes.md)).
Its JSON is `buildFoundationalSeed()`, and `foundational-seed.test.ts` fails if the
two drift. The seed unit (`prisma/seeds/app-lelanea/015-foundational-documents.ts`,
`fp4`) writes the same rows once, only while no collection row exists, so after
the migration it skips, and a re-seed never undoes an admin edit. A change to the
file does not reach an existing database; one that must, ships as a new `app_`
migration, and an edit goes through the admin ([below](#editing-her-content-in-the-admin)).

`lib/app/content/seed-input/foundational-seed.ts` is the one module that still imports
`lelanea_foundational_documents.json`. It builds the seed, holds the section-key
map, and provides the file-level placeholder checks. Nothing a request reaches
should import it (t-89 makes that a rule).

## Her words in the knowledge base: the mirror

Since t-90 five of the seven documents are also in the knowledge base, so the
agent can find her answer when someone asks what this work is, or why it
exists. `search_knowledge_base` can only find what is there. The row stays
authoritative; the mirror is an index that is rebuilt from it and never read
back into the app.

| Mirrored (category `onboarding` or `about`)                                                                | Never mirrored (category `legal`)                |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `the_initiation`, `the_heart_behind_lelanea`, `the_mission`, `about_the_creator`, `the_lineage_of_lelanea` | `disclaimer` ("The Lelanea App"), `terms_of_use` |

**One reconcile does all of it:** `reconcileKnowledgeMirror()` in
`lib/app/content/knowledge-mirror.ts`. Each mirrored document becomes one
`AiKnowledgeDocument`, uploaded through the platform's own `uploadDocument`
(no chunker or embedder of ours), with its `app_knowledge_designation` row
carrying `sourceKey` `foundational:<id>`. That key is how an edit finds the same
document and a removed row deletes it. Merge fields are dropped with the comma
that sets them off (`Welcome, {{first_name}}.` becomes `Welcome.`), because a
retrieved passage is quoted to a person.

- **Idempotent.** Unchanged text (same SHA-256 as the document's `fileHash`)
  writes nothing and makes no embedding call.
- **Changed text** re-ingests into the same document (`rechunkDocument`), so its
  id, tags and any re-designation survive.
- **Designated `knowledge` / `public` once**, when the mirror first creates the
  document's designation row, and only for a family with no tag yet. After that
  the tags are the admin's. They can re-designate at `/admin/app/knowledge`, or
  clear the purpose so the agent stops retrieving it, and the mirror leaves the
  choice alone through every later run and re-ingest.
- **Never adopts someone else's document.** If the upload deduplicates to a
  document an admin uploaded or designated, that one document fails.
- **Safe on empty.** With no foundational rows at all it does nothing, rather
  than delete every mirror.
- **One failed document does not stop the rest.** It is reported, and the next
  run retries it.

**Three callers, because no single one reaches every database:**

| Caller                                                  | When it runs                          | Why it is needed                                                         |
| ------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------ |
| `seedFoundationalDocuments` and every admin write       | after every write through the service | an edit must not leave the agent recalling the old words                 |
| seed `app-lelanea/020-knowledge-mirror`                 | `db:seed`, once per source hash       | on `db:reset` the rows come from a migration and seed 015 writes nothing |
| `GET /api/v1/app/cron/knowledge-mirror` (`vercel.json`) | daily, 04:17 UTC                      | production seeds only when asked, and nothing can embed from a migration |

**Not a migration** (it needs an embedding call). **Not the maintenance tick**,
because on Vercel nothing calls the tick, and when something does it runs app
jobs after answering, where the function can be frozen. See the journal
decision "Knowledge mirror (t-90)…".

**The cron reconciles each org's own mirror** (t-115). At `single`, the
install org alone: nothing scopes a read there, so a pass for another org
would read the install org's rows. At `multi`, every active org, each inside
its own scope, starting at a different org each day so a slow one cannot
always crowd out the same others; it starts no org after 30 seconds, leaving
the rest for a later run. One org's failure is logged and the next org still
runs. The response is 500 when anything was left undone, naming each failed
document, each org whose reconcile threw and each org not reached; and 500
when there is no active org at all, which is a failed read, not a clean run.

**The cron route needs `CRON_SECRET`** (16+ characters) in the Vercel project.
Vercel Cron sends it as `Authorization: Bearer …`. Without it the route refuses
every request with 503, so an unconfigured deploy fails visibly in the cron log
rather than silently.

**The seed unit skips, with a warning, when no embedding provider is
configured**, so CI's smoke job and a fresh clone still seed everything else. The
mirror then comes from the cron route: on production its daily schedule, and
locally `curl -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/v1/app/cron/knowledge-mirror`.
With a provider, a failed document makes the unit throw, so the runner records
nothing and the next `db:seed` retries.

**Values reuses this** for the value explorations: a new source prefix and a
reader in the same module, not a second path.

## The journey, the questions and the resources: the database

Since t-87 three more collections live in `app_` tables, on the pattern the
documents set: one row per thing a surface shows, a full snapshot per revision
from the first write (`origin: seed | admin`, `editorId` → `user`
`ON DELETE SET NULL`), write-once seeding, and a data migration
(`20260928100100_app_journey_questions_resources_data`) so every environment has
the rows the moment it migrates. The files only seed them.

| Collection  | Tables                                                                        | Service (`lib/app/content/`) | Seed unit                    |
| ----------- | ----------------------------------------------------------------------------- | ---------------------------- | ---------------------------- |
| The journey | `app_journey`, `app_journey_tier`, `app_journey_module` (+ revisions)         | `journey-store.ts`           | `016-journey-structure.ts`   |
| Questions   | `app_question_set`, `app_discovery_question` (+ revisions)                    | `question-store.ts`          | `017-discovery-questions.ts` |
| Resources   | `app_resource_collection`, `app_resource`, `app_resource_words` (+ revisions) | `resource-store.ts`          | `018-resources.ts`           |

| Function                                                            | Returns                                                                                                          |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `getJourneyStructure()`                                             | five tiers, seventeen modules, their phases — the rows joined with the roster                                    |
| `getDiscoveryQuestions()`                                           | the onboarding questions, each with its weight, the preamble and the pacing ([`onboarding.md`](./onboarding.md)) |
| `getResourcesLibrary()`                                             | collection + provenance, every video, audio piece and article, every key's words                                 |
| `getResource(id)`                                                   | one video, audio or article, or `null` — the suggestion tool's per-call lookup                                   |
| `selectResourcesFor(key, { pin? })`                                 | what the drawer shows for one open thing, or `null` for an unknown key                                           |
| `seedJourneyStructure` · `seedDiscoveryQuestions` · `seedResources` | write everything and each v1 revision — **once**                                                                 |

All async, read per request with no cache, and an unseeded database throws
`ContentNotSeededError`, as the documents' do. Each has a pure `*-view.ts` that
projects a row into the served shape and validates its JSON on the way out, and
a `*-seed.ts` that is the one place its file is still imported.

**The journey's structure is not in these tables.** Which modules exist, their
number and their tier are the code roster, `lib/app/journey/roster.ts`; the
rows own the words, including every module's title. See
[`journey.md`](./journey.md#who-owns-what-t-87) for why, and how the registered
module names are derived from the rows at startup.

**Videos, audio and articles share `app_resource`**, because they share one id
namespace (the suggestion tool and the drawer's pin resolve by id). A video or an audio
piece has a duration and a link; an article has a reading time and exactly one of a link and
a document (the row's `documentSlug` names it, and `documentId` is the foreign key
to that document's generated id in `app_foundational_document`). Every
row is run through the same `videoSchema` / `articleSchema` the file was, on
write and on read. The resources seed also refuses a key that names no module
in the database, so it runs after the journey's.

**The stored kinds are `video`, `audio` and `article`** (`RESOURCE_KINDS` in
`resource-view.ts`), and those are the only words for them anywhere: code,
copy, the AI's prompt and tool, docs and tests (owner ruling, 24 Sept 2026).
`20261001100000_app_resource_kinds` renamed the earlier stored values on every
existing database; `tests/unit/lib/app/resource-vocabulary.test.ts` fails the
build if the old words come back. "Readings" is allowed in a sentence (owner
ruling, 31 Dec 2026), as in the Heart page's line about Resources, and never as a
kind.

**Every served item carries its `revision`**, and every route's ETag covers the
whole payload, so an edit to any row changes the ETag. A parity test per
collection (`tests/unit/app/api/v1/app/content/*-parity.test.ts`) proves the
route returns exactly the record the pages — or, for the resources, the voice
block and the chips — are served.

**In conversation the library is read once per turn.** The voice block's
offering (`lib/app/resources/offering.ts`, `loadResourceOffering`) reads it once
and the journey only when there is something to offer. `suggest_resource`
looks up its one id per call. A reload or a replay reads the library once for
every chip it resolves (`loadLibraryForChips`), and not at all when nothing was
suggested; if the read fails, the replies are shown without chips and a warning
is logged.

**Her list of videos, audio and articles is operator content** (owner ruling,
30 Sept 2026), entered at Admin → App → Content → Resources rather than added to
`seed-data/drafted/lelanea_resources.json`: once the library is written, the file
reaches only a database that was never seeded. An entry reaches only the database
it is made in, so her list is entered on production; dev and preview keep the
seeded, empty lists unless someone enters test content there, or carries the
library across with the page's export and import. That is accepted: her list is
content, not something a build needs.

The rows stay in `app_resource*` and are edited on this app page, not in each
module's Framework → Modules area, under the 28 Sept 2026 ruling on this
feature: no Daybreak element models a resource list, and Daybreak has no seam
yet for a leaf to add a module tab (daybreak#281, ask 2). When it has one, a
module's resources move there to be edited; the rows do not move.

## The voice overlays and the golden set: the database

Since t-88 the context-selected voice overlays live in `app_` tables on the same
pattern, and the golden set gained a one-row pointer beside the platform dataset
that already held its prompts. [`voice.md`](./voice.md) has the reasoning for
both; what belongs here is where the seam is.

| Collection     | Tables                                                                               | Service (`lib/app/content/`) | Seed unit                 |
| -------------- | ------------------------------------------------------------------------------------ | ---------------------------- | ------------------------- |
| Voice overlays | `app_voice_overlay_set`, `app_voice_overlay` (+ revisions)                           | `voice-overlay-store.ts`     | `019-voice-overlays.ts`   |
| Golden set     | `app_voice_golden_set` (+ revisions) — the pointer only; the prompts are `AiDataset` | `golden-set-store.ts`        | `004-voice-golden-set.ts` |

| Function                          | Returns                                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| `getVoiceOverlays()`              | the set, its overlays in authored order, the labelling copy, `coreOnly` |
| `getGoldenSetPointer()`           | which golden set version is current, and its provenance                 |
| `seedVoiceOverlays(seed, client)` | the set, the overlays, each revision 1 — **once**                       |
| `seedGoldenSetPointer(seed, …)`   | the pointer and its revision 1 — **once**                               |

Async, read per request with no cache, `ContentNotSeededError` when unseeded,
no fallback to the file, a pure `*-view.ts` projection that validates the JSON
columns on the way out, a `*-seed.ts` that is the one place the file is still
imported, and a data migration per collection
(`20260929100100_app_voice_overlays_data`,
`20260929100400_app_voice_golden_set_data`) — all as t-86 and t-87 set it.
**Every row is seeded `draft`**: these two files were drafted in her register
rather than transcribed from her, and a seed cannot say she has signed them off.

**The golden set's row is a pointer and nothing more, and that is `fp4`.** The
prompts stay in `AiDatasetCase` and the control's instructions on the control
agent, both written by seed 004. Copying either into a table of ours would give
the prompts two writable homes. What the dataset could not hold is which version
is current — it is keyed by the version — which is why that one field is a row.

**Neither store is re-exported from `@/lib/app/content`** — only their types
are — for the reason the documents' store is not: that module is imported by
code that must stay free of the database, and a test walks its import closure.
`getVoiceOverlays()` comes from `@/lib/app/content/voice-overlay-store`, and it
is async.

**Not every unseeded read is a 500.** The overlays are read by a chat context
contributor, and Sunrise's `buildContext` catches a throwing contributor,
degrades to a placeholder and leaves it uncached. A turn on an unseeded database
loses her register, not the turn. See
[`voice.md`](./voice.md#an-unseeded-overlay-database-does-not-fail-a-turn).

## The barrel, and the seed-input folder

`lib/app/content/index.ts` **reads no file at all** as of t-89. It carries the
shapes every surface renders — re-exported from the `*-view.ts` modules beside
it — and `findPlaceholders`, and nothing else. The reads live on the
`*-store.ts` modules, which are deliberately **not** re-exported from it: the
barrel is imported by code that must stay free of the database, such as the
voice fingerprint, and a test walks that import closure.

The two accessors that still parse a file moved out with the rest:

| Function                      | Module (`lib/app/content/seed-input/`) | Returns                                                      |
| ----------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| `getVoiceFingerprint()`       | `voice-fingerprint.ts`                 | the always-on voice core, and its provenance                 |
| `getVoiceGoldenSet()`         | `voice-golden-set.ts`                  | the authored prompts, the control's prompt, the dataset copy |
| `listDeclaredPlaceholders()`  | `foundational-seed.ts`                 | placeholders the file declares                               |
| `listOccurringPlaceholders()` | `foundational-seed.ts`                 | placeholders present in the file's prose                     |

Each parses its file on first use and memoises for the life of the process;
static JSON imports rather than `fs`, because `lib/app/**` may not touch Node
built-ins. Their callers are the seed units, the smoke scripts and tests.

**Everything a store or a seed-input accessor returns is memoised and deeply
frozen.** Each accessor
projects once and hands out that same object on every later call — the served
payloads are constant for the life of the process, so rebuilding seventeen
modules per request bought nothing. That makes the result shared, which makes
mutating it a way to rewrite the authored copy for every later request in the
process. In-place placeholder substitution is the obvious way to write that bug.

Two lines of defence, and the type is the first. Served shapes are
`DeepReadonly`, so both `structure.tiers.sort(...)` and the subtler
`block.text = block.text.replace(...)` are compile errors rather than a 500 on a
public page — the second is the one a shallow `readonly Block[]` misses, and it
is exactly the substitution case. The freeze catches whoever casts past the type
or arrives through `any`. **Copy before you transform.**

Release-2 content — the Values module, the reference framework, the sixteen value
explorations — is validated but not served yet, and lives in
`lib/app/content/seed-input/values.ts`. It is seed input like the rest, so
nothing at runtime reaches it and `value_explorations.json` (271KB) is in no
bundle at all.

## Endpoints

| Route                                         | Auth       | Notes                                                            |
| --------------------------------------------- | ---------- | ---------------------------------------------------------------- |
| `GET /api/v1/app/content/documents`           | public     | index, no prose                                                  |
| `GET /api/v1/app/content/documents/[id]`      | public     | blocks; 404 on unknown id                                        |
| `GET /api/v1/app/content/journey-structure`   | public     | tiers, modules, phases                                           |
| `GET /api/v1/app/content/screens`             | public     | the [App's own words](#the-apps-own-words), by screen and field  |
| `GET /api/v1/app/content/discovery-questions` | `withAuth` | the questions a member gets                                      |
| `GET /api/v1/app/content/resources`           | `withAuth` | the library: videos, audio, articles, her words per key          |
| `GET /api/v1/app/content/resources/[key]`     | `withAuth` | what the drawer shows for one open thing; `?pin=` puts one first |

Each carries a weak `ETag` and answers `304` to a matching `If-None-Match`, and
each keeps the platform's `private, no-cache` default.

Each `withAuth` route declares `ownership: { decidedBy: 'nothing' }` (Sunrise
0.12.0's authorization seam — `.context/auth/authorization.md`): it serves
published content and has no per-user rows to narrow. The declaration is
load-bearing, not decoration — without it the guard answers every non-admin
member 500 (`OwnershipDecisionMissingError`).

The ETag is recomputed per request and deliberately not memoised, even though
the payloads are constant for the life of the process. `computeETag` lives in
`lib/api/etag.ts`, which imports `node:crypto`; caching it inside
`lib/app/content` would pull a Node built-in into the tier that must stay
framework- and runtime-agnostic, and caching it in each route means a copy
per route of a mutable module-level variable. The saving is a SHA-256 over a few tens of
kilobytes — well under a millisecond, against request overhead orders of
magnitude larger. Not worth either price.

**Do not mark these `public`** — an earlier draft did, reasoning that the
unauthenticated payloads are identical for every caller and a CDN could hold
them. Two things make that wrong. `checkConditional` hard-codes the private
default on its 304 (`lib/api/etag.ts`, Sunrise-owned, so not ours to change), and
RFC 9111 §4.3.4 has a cache update its stored headers from the 304 — so the first
revalidation flips the entry back to private and the shared cache stops serving
it. And `proxy.ts` attaches a per-visitor `Set-Cookie` to these responses, which
a shared cache would then replay to other visitors. The directive delivered
nothing and risked that; the ETag delivers the saving on its own.

Rate limits are inherited from the `/api/v1/**` section policy applied by
`proxy.ts`; no handler calls a limiter.

**Not served, deliberately:** the maintainers' working notes — `reviewNotes`
("the effective date is still unfilled"), `sourceFile` provenance, and, on the
journey structure, module `notes`, `appBehavior`, `contentNote`, `contentFile`
and module-level `contentRef` (which names files on disk). They are notes _about_
the words, not the words.

Every projection is field-by-field for this reason, at **every** level —
tiers, modules, phases, phase tiers. Since t-87 the journey's runs at the seed
(`journey-seed.ts`), so a note never reaches a row either. `getJourneyStructure`
originally returned `file.modules` wholesale and published all of the above to
anonymous callers; both the security review and `/code-review` caught it. Listing
served fields explicitly is what makes a new authored annotation withheld by
default rather than published by default — so **add to a projection
deliberately, never widen one to "pass through" a new field**.

The two fields that do survive the journey projection are there on purpose:
`contentRef` on a phase is a link a client turns into a `/documents/:id` request,
and `proposed` marks a phase that is a proposal rather than authored material.

`proposed` being public is not a leak, and the emptiness it hints at is not one
either. The product description settles this: release 1 "carries no module
content — not even Values", the modules "appear as a real, navigable map with
empty interiors", and "the whole journey is always visible, including the parts
not yet touched". Fifteen of the seventeen modules serve `phases: []` today, by
design; that map _is_ the release-1 deliverable. Withholding `proposed` would
render one proposal identically to built content, against a spec whose stated
aim is being "honest about what it is".

## Block types

A document's `blocks` are a discriminated union on `type`:

- `heading` — `text`, `level`; `number` on the numbered clauses of the Terms of Use
- `paragraph` — `text`
- `list` — `style: 'unordered'`, `items`

`text` and list `items` may carry `**bold**` inline markdown (the Disclaimer and
the Terms of Use use it). No other inline syntax appears in the source.

**There is no `quote` block in the foundational documents.** The renderer task
(§02 t-4) asks for "quote italic where a block is marked as such"; nothing marks
one across all seven documents, so that branch has no input to render. Quote
blocks with an `attribution` do exist — in `values_module.json`, which is
release-2 content and not served. Checked so the renderer does not go looking.

## Placeholders

Three, and the test suite pins that set exactly:

| Placeholder         | Document         | Meaning                         |
| ------------------- | ---------------- | ------------------------------- |
| `{{first_name}}`    | `the_initiation` | app substitutes; appears twice  |
| `[Month Day, Year]` | `terms_of_use`   | **unfilled** — a launch blocker |
| `[Support Email]`   | `terms_of_use`   | **unfilled** — a launch blocker |

`tests/unit/lib/app/content/placeholders.test.ts` scans the real prose and fails
if a fourth bracket appears, because a placeholder nobody substitutes ships to a
reader as literal `[Support Email]`. Introducing one is fine — update that test
_and_ whatever substitutes it.

Per decision D7, `{{first_name}}` falls back to "Welcome." with the comma
dropped when there is no name on file.

**D7 is written for the opening line, and there are two sites.** The second is a
vocative bracketed by _two_ commas, so dropping only the leading one leaves a
broken sentence:

| Authored                                      | No name on file              |
| --------------------------------------------- | ---------------------------- |
| `Welcome, {{first_name}}.`                    | `Welcome.`                   |
| `You, {{first_name}}, are far more powerful…` | `You are far more powerful…` |

So the rule `applyFirstName()` implements is: take the comma before the field,
the field, and a comma directly after it. It does not handle a field that
_opens_ a sentence (the capital would be lost with the preceding word); no such
line exists, and a third site would surface in the placeholder test above,
which is the moment to revisit the function.

**The list of them is worked out from the words, never typed** (t-201):
`documentPlaceholders` on every admin save, and on every file read by the seed
or an import, whose own `placeholders` are ignored. A list typed into a box and
split at commas once stored `[Month Day, Year]` as two values. `[First Name]`
typed in the words is stored as `{{first_name}}`, the only spelling that is
filled in. `20261231100000_app_document_values_repair` put right the rows that
had either fault.

**A blank line inside a block starts a new paragraph.** Stored blocks that hold
one are split when they are read (`withParagraphs`, in `toDocumentDetail`), so
every page, the gate, the API and the knowledge mirror agree, and nobody's
stored words are rewritten. The next time an admin changes the document's words,
they are stored split. `toStoredDocument` is the row as it is, for the admin and
the export. Bold that runs across the break is closed and opened again on each
side (`boldInEach`), for a page's own words too.

## Rendering

`components/app/content/authored-document.tsx` is the **only** place an authored
block list becomes markup. One renderer is the point: the description forbids
paraphrase and forbids reflowing her single-sentence cadence into prose, and two
pages with two ideas of what a document looks like is how that erodes.

The second consumer of her words is the resources drawer
(`components/app/shell/resources-drawer.tsx`, §14 t-75), which renders a
`words` passage — a quote and its paragraphs, not a block list — from
`/resources/:key`. It is held to the same rule: every paragraph is its own
element, every string reaches the DOM as a React child, and nothing is
re-flowed. An article that names a `documentId` links to the page the site
renders that document on (`DOCUMENT_PAGES` in the drawer, pinned to the real
collection by its test); the welcome has no page and renders as a row that goes
nowhere.

`<AuthoredDocument document={…} firstName={…} />` — a server component. It takes
a `FoundationalDocumentDetail` straight from the store and renders the category
eyebrow, the title, the subtitle where there is one, and every block in authored
order.

**It is not a markdown renderer and must not become one.** The files declare
`textFormat: "markdown-inline"` and use exactly one inline construct, `**bold**`.
The inline pass recognises that and nothing else; every string reaches the DOM as
a React child, so there is no `dangerouslySetInnerHTML` and no HTML parser in the
path. A test asserts that of the source, with comments stripped — the docblock
names the API in order to rule it out.

**Substitution happens in the renderer, never on the way out of a store.** The
served shape is deep-frozen precisely so a per-reader edit cannot leak into every
other reader, and `{{first_name}}` is a per-reader edit. A test renders
with a name and then re-reads the document to prove the authored text is intact.

**Headings.** The document title is the page's only `h1`; authored levels render
as written, clamped into `h2`–`h6`. Every heading in the seven documents is level
2 today, so the clamp has no live input — it is there so a deeper outline
degrades rather than emitting a second `h1`. A numbered clause renders its
`number` as a prefix inside the heading, with a real space, so a copied heading
reads `1. About Lelanea`.

**Cadence.** `the_initiation` carries `renderStyle: "cadence"` and a `renderNote`
saying not to merge its beats into flowing prose. Each beat is already its own
`<p>`, which is most of the promise; a cadence document additionally gets
`whitespace-pre-line`, so a line break authored _inside_ a beat survives. No
block contains one today.

**Unresolved placeholders** are highlighted outside production and plain inside
it. `[Month Day, Year]` and `[Support Email]` are launch blockers; the highlight
is how they stay visible to whoever is looking at the page, and in production a
reader is shown the copy, not our editorial state.

**Type comes from the `.brand-*` utilities** in `app/brand-theme.css`, which
carry no colour by design — and which are scoped `[data-surface='consumer']`. So
`brand-display` and `brand-eyebrow` are inert on a page that does not carry that
surface, and the test asserting them checks the class string, not the computed
type: it would pass on such a page. Layout — measure, page chrome, the
descriptive eyebrow the prototype uses per section — belongs to the page that
mounts this, and so does setting the surface.

## Selecting part of a document

`lib/app/content/sections.ts`. A **designed surface** shows one part of a
document inside the site's own chrome. `/data` lifts the disclaimer's "what it
is", "what it is not", crisis guidance and coaching-versus-therapy sections into
columns, cards and a red box. A disclosure is the right thing to select this
way, because it must track its source. A page's own copy is not: see
[Words a page owns](#words-a-page-owns).

**Passages are named by section key (t-86).** Every stored block carries a
`section` key or `null`. The owner named the keys (journal: "Section keys for her
documents (t-86)"), and the seed puts them on the blocks from the map in
`foundational-seed.ts`, pinning each range by its first and last words:

| Document     | Key              | Shown on                             |
| ------------ | ---------------- | ------------------------------------ |
| `disclaimer` | `purpose`        | `/data`, "it is designed to support" |
|              | `purpose_limits` | `/data`, beneath both columns        |
|              | `is_not`         | `/data`, "it is not"                 |
|              | `is_not_context` | `/data`, the note under that column  |
|              | `coaching`       | `/data`, coaching and therapy        |
|              | `crisis`         | `/data`, the crisis box              |

The seed still writes seven more keys, on `the_initiation`,
`the_heart_behind_lelanea` and the Disclaimer. The home page and the emails
selected by them until t-199. Nothing reads them now, so an admin may drop them;
`readers.test.ts` names them.

A key's blocks must be contiguous; `storedDocumentBlocksSchema` rejects a key
that resumes after another block. Keys are in the API response (`sections` on
the document, `section` on each block). Which sections a surface shows is that
client's decision.

| Function                         | Returns                                                |
| -------------------------------- | ------------------------------------------------------ |
| `requireDocument(id)`            | a document, throwing rather than returning `null`      |
| `selectSection(doc, key, opts?)` | the key's blocks; a heading only with `includeHeading` |
| `selectSectionText(doc, key)`    | the key's paragraphs and list items; never empty       |
| `selectSectionHeading(doc, key)` | the key's heading, for a surface that sets it aside    |

**Everything here throws rather than degrading, and that is the design.** An
empty result is a page that renders its "it is not" column as a blank box under
a green tick and says nothing at all — silently, on the most legally sensitive
surface in the site. A 500 on a content-integrity failure is loud and correct.

`tests/unit/lib/app/content/sections.test.ts` pins the opening and closing words
of every key a surface uses, and proves a block inserted above a key moves
nothing. `foundational-seed.test.ts` proves a range whose pins no longer match
fails the seed rather than keying the wrong passage.

**A heading reaches the screen by being read, never typed.** Pass
`includeHeading` or call `selectSectionHeading` and let the words come from the
row.

## Words a page owns

t-199, owner ruling 30 December 2026: **each page, App screen and email owns its
own words.** Editing one changes one place. The home page and both emails used to be
cut from her documents by section key, and it went wrong the first time she
rewrote one: a new welcome statement put five paragraphs in a home page card
sized for three lines, and into the waitlist email.

| Where                                       | What                                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `app_page`, `app_page_revision`             | one row per page, its words as JSON by field key; one snapshot per published version  |
| `lib/app/content/page-definitions.ts`       | which pages and fields exist, how much each place holds, what a page shows but shares |
| `lib/app/content/page-words.ts`             | the schema, the tidy applied to typed words, and why a set of words cannot be shown   |
| `lib/app/content/page-store.ts`             | `getPageWords(id)`, and the write-once seed                                           |
| `lib/app/content/admin/pages.ts`            | export and import, as the bundle's `pages` section                                    |
| `components/app/content/page-text.tsx`      | one paragraph rendered: `**bold**`, and a single line break kept                      |
| `seed-data/drafted/lelanea_page_words.json` | the first words, through seed 027 or `20261230120100_app_page_words_data`             |

- **The list is code; the words are rows.** A field is a place in a layout. Its
  `room` is how many characters the place holds, and more is refused.
- **`surface` is `desktop`, `app` or `email`.** "App" always means iPhone and
  Android together; the website is "Desktop (web)" in the admin.
- **A blank line starts a paragraph; a single line break is kept.**
- **`{{first_name}}` is filled in only where a field says so** (`firstName`), and
  refused elsewhere. `[First Name]` is turned into it, and any other `{{…}}` is
  refused.
- **Bold markers are dropped from a `plain` field**, such as a search description
  or a button, where they would show as asterisks.
- **The welcome email's greeting is Lelañea's rewritten welcome statement** of 9
  December 2026 (`20261230140000_app_welcome_email_greeting`), copied once. The
  home cards and the waitlist email keep their original short text.
- **Still shared, on purpose:** long pieces shown whole, the Disclaimer passages
  on `/data`, and the journey's names on the home page (`borrows`).
- **Adding a page or an App screen** takes its definition, its first words in the
  seed file, and a migration that inserts its row and first revision where it is
  missing. `20270101100000_app_invitation_words` is the example. It fills only an org
  that already has page words: a row added to one with none would make the
  seed, which writes only while there are none, skip every other page.
- **Adding a field** takes four things: the definition, the page that reads it,
  its first words in the seed file, and a migration that adds it to stored rows.
  A row missing a field fails to read rather than rendering a hole.

### Editing a page's words

t-200. `/admin/app/pages` lists the pages by surface; opening one shows the real
page, whose own words are typed where they stand. A list beside it holds every
field by name, for the words that are not on the page and for a keyboard.

| Where                                          | What                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| `app_content_draft`                            | one draft per page, shared by every admin; deleted on publish or discard |
| `lib/app/content/admin/page-editor.ts`         | draft, publish, discard, history, restore, and the two locks             |
| `app/api/v1/admin/app/pages/**`                | the routes, all `withAdminAuth`                                          |
| `lib/app/content/page-preview.ts`              | whose words a page shows, and the marks the editor finds them by         |
| `components/app/admin/pages/page-dom.ts`       | reading and writing words in the previewed page                          |
| `components/app/admin/drafts/use-draft.ts`     | keeping a draft while someone types, for a page and a document alike     |
| `components/app/admin/pages/use-page-draft.ts` | a page's words as that hook keeps them                                   |

- **Nothing goes live until Publish.** Typing and restoring write the draft. A
  draft that says what is published is deleted, so a draft always has changes.
- **`?words=draft` shows an admin the draft on the real page.** The session is
  checked on the server before the draft is read. For anyone else the flag does
  nothing: published words, no marks.
- **The page is fetched into the frame, not framed.** The site sends
  `frame-ancestors 'none'`, so the editor fetches the HTML, removes its scripts
  and sets it as `srcdoc`. Not a `sandbox`: Safari does not deliver a parent's
  listeners into a sandboxed frame.
- **A save, publish, restore or discard names the draft it read, by `id` and
  `version`.** Both, because a page's next draft starts at version 1 again. A
  save and a publish also name the published `revisionRead`: a save that would
  start a draft from older words is refused, since every field is saved whole
  and it would undo what was published since. Any of these having moved is a 409
  (`draft_moved` or `revision_moved`), which the editor treats alike: it stops
  saving, keeps what was typed on screen, and offers the latest words.
- **A save that fails by itself never takes the keyboard.** It is the hook's
  `problem`, shown until a save works. `<SaveError>` is for a button that was
  pressed.
- **Leaving keeps the words.** They are saved on the way out, and the admin is
  asked first only when the last save failed or was refused. The list and the
  editor each read once more when they open, after any such save
  (`draftsKept`), because Back shows a page as the browser first had it.
- **A draft may overflow its place; publishing it is refused**, naming the field.
- **To make a page editable**, spread `marks.field('<key>')` on each element that
  holds a paragraph of the field, and `marks.borrowed('<collection>')` on a part
  whose words are edited elsewhere. The element must hold that paragraph and
  nothing else. Map a `text` field with `marks.paragraphs(words)`, not
  `paragraphsOf`: while a field is empty it gives the editor one empty paragraph
  to type in, and a visitor none.
- **The preview runs no script, so it says so.** Its controls are out of the tab
  order, and `data-lit="false"` tells a canvas drawing to show its still copy.
- Publish, restore and discard are in the audit log. A draft save is not.
- **An App screen is edited the same way, on a sketch.** The real screen is not in
  this repo, so the preview route draws the fields on a plain phone
  (`components/app/admin/pages/app-screen-sketch.tsx`), labelled as a sketch. A
  field's `sketch` says whether it is drawn as a title, a button or a link.

### A screen with no address

t-205. A stage of the introduction is a website page (`surface: 'desktop'`) that
sits behind sign-in and shows once, so nothing public opens it. The Invitation is
the first, and the Heart Behind Lelanea (`heart`, t-206) the second. The Heart
page's card titles also name the four pieces everywhere inside the app
([`onboarding.md`](./onboarding.md#stage-2-the-heart-behind-lelanea-t-206)).

- **Its definition has `previewPath`, not `path`.** The editor and the pages list
  fetch it there with `?words=draft`, as they fetch any page.
- **`app/(stage-preview)/app/introduction/[stage]/page.tsx` answers it**, for an
  admin only; anyone else gets a 404. It draws the stage's real components with
  the site's own styles. The preview API route cannot: it renders HTML without
  the site's stylesheet, and cannot run client components.
- **To add a stage**, give its page a `previewPath` and add it to `STAGES` in that
  file.
- **A stage is a client component, so it cannot be handed `marks`**, which is
  functions. Spread `marks.field(key)` into a plain object on the server, one per
  field, as `loadInvitation` does.
- **A button holding a field is drawn as a plain box in the editor**
  (`prepareHtml`), because words cannot be typed inside a real one.
- **A field whose words are an attribute**, such as the prompt inside an empty box,
  has nowhere to be typed. Give it `offPage`, and it is edited from the list.
- **`whole: true` on a `borrows` entry** says the page shows the whole document.
  The file that shows it is then what "Shown in" lists, so it is not named twice.
- **Export and import treat it like any page.** A file made before the page
  existed leaves its words as they are.

### Editing a long piece

t-201. A foundational document opens at `/admin/app/content/documents/<id>`: its
words first, "Shown in" beside them, its settings folded away. It has the same
draft, review, publish, discard, versions and restore as a page, and every rule
above about drafts holds for it.

| Where                                      | What                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `lib/app/content/admin/drafts.ts`          | the draft row and its lock, shared with pages                            |
| `lib/app/content/admin/document-editor.ts` | draft, publish, discard, history, restore                                |
| `lib/app/content/admin/document-draft.ts`  | what a draft holds, how typing is tidied, and why it cannot be published |
| `app/api/v1/admin/app/documents/**`        | the routes, all `withAdminAuth`                                          |
| `components/app/admin/drafts/`             | the header, review, versions and discard that pages and documents share  |
| `components/app/admin/documents/`          | the document's screen, and its comparison, paragraph by paragraph        |

- **Publishing goes through the documents service** (`writeDocumentIn`), so a
  published draft keeps every rule a document write has.
- **Changed words people agree to need a confirmation.** Publishing the
  Disclaimer or the Terms is refused (409 `agreement_not_confirmed`) unless the
  request says `askAgain`, which the review sends once its box is ticked. The
  content API's own save and restore are held to it too. An import is not: its
  file must carry a new version, and its preview is the confirmation.
- **A draft never holds the published version label.** Empty means "the next one
  if the words changed". A label the document has had before is refused
  (`version_used`), and the next one skips past them, because whoever agreed to
  that label would not be asked again. Restoring brings back words, not a label.
- **Words nobody changed stay as stored.** Opening a document, or changing a
  setting, does not split a stored blank line or tidy a title. The one exception
  is the reader's name stored as text (`[first name]`), which nothing fills in:
  such a document opens ready to publish, and any save corrects it.
- **A new order or language is not a change of words.** Both make a revision, so
  "changed since you opened it" looks past revisions that changed only
  `position` or `locale`, for the draft's warning, a first save and a publish.
- **Restoring what is already published is refused** (`nothing_to_restore`), for
  a page as well. It would delete the draft everyone shares.
- **"Shown in" is checked against the code.** `PLACES_BY_FILE` in `readers.ts`
  lists which file shows which document;
  `tests/unit/lib/app/content/admin/readers.test.ts` works the same out from the
  loader calls and fails on any difference, on an address a file does not
  answer, and on a call it cannot read. A page that shows part of a document
  says so in its `borrows`.

### The App's own words

t-202. For whoever builds the iPhone and Android App. Its screens are entries in
`page-definitions.ts` with `surface: 'app'`, edited and published like any page.

**The list is provisional.** The owner has not confirmed it. To change it before
the App ships, edit the definitions and the seed file, and ship a migration. The
screens are Welcome (sign in, or use an invitation: the App has no waitlist),
Sign in, and what the conversation, the journey, Lelanea's notes and the
resources say before there is anything in them.

`GET /api/v1/app/content/screens` needs no session and returns every screen:

```json
{
  "success": true,
  "data": {
    "screens": [
      {
        "id": "app_sign_in",
        "revision": 1,
        "words": { "headline": "Welcome back", "button": "Sign in" }
      }
    ]
  }
}
```

(Shortened: a real answer has every screen and all of its fields.)

- **Only published words.** No request, an admin's included, gets a draft from it.
- **Find a screen by `id` and a phrase by its key in `words`**, never by position
  or by what it says. Both are in `page-definitions.ts`.
- **An id or a field key never changes once the App has shipped**, and neither is
  removed while a version of the App that reads it is in use. People keep old
  versions for months. To replace a phrase with a different one, add a field.
- **Ship the App with a copy of the words.** Show that copy when there is no
  connection, when the request fails, and for any screen or field the answer does
  not have. Ignore any the App does not know: a new one reaches old versions too.
- **Every field is sent, and none is empty.** A stored screen that is missing or
  lacks a field makes the whole request a 500, never an answer with a gap in it.
- **Keep the `ETag` and send it back as `If-None-Match`.** A 304 means nothing has
  changed. Asking when the App opens is enough. `revision` goes up each time a
  screen is published.
- **How words are written.** A blank line (`\n\n`) starts a paragraph, a single
  `\n` is a line break, and `**words**` is bold. A field marked `plain` or drawn
  as a title, button or link has no bold, and a `line` field has no breaks.
- **`room` is the most characters a field can hold.** Design for that length, not
  for today's words.
- **The reader's name is not used.** The answer is the same for everyone, so
  nothing on the server could fill it in, and publishing `{{first_name}}` in one of
  these fields is refused. If a screen shown after signing in ever needs it, mark
  the field `firstName`: the App is then sent `{{first_name}}` as written and fills
  it in itself, or drops it and the comma before it when there is no name, as
  `applyFirstName` does here. Ship the App version that can do that first.

## No authored sentence is typed into the public site

The owner's t-6 ruling: **the authored documents win outright.** The prototype
supplies layout, section labels, eyebrows and rules; every sentence a visitor
reads is rendered from the database at request time (the rows are seeded from the
JSON). Where the two disagree — and they
do, often — the document is right.

`tests/unit/app/public/authored-provenance.test.ts` enforces it across
`app/(public)/**`, `components/app/site/**` and, since t-86,
`components/app/emails/**`. Every run of six consecutive
words in every authored paragraph is a sentinel, and none may appear in source
with comments stripped and punctuation normalised. Six words catches a **re-cut**
— a sentence with a clause trimmed off the front, which is the failure that
actually happens and which comparing whole strings would miss.

Since t-199 the home page's words are its own rows rather than her documents',
and the rule is the same: they are in the database, not in the source.

It is not theoretical. Adding it surfaced four separate violations that had
shipped in t-5 and that nothing else in the tree could have seen:

- the home page's `h1` and lede — blocks 0 and 1 of `the_heart_behind_lelanea`
- its quote band — that document's closing two beats
- all three "what this is" card bodies — re-cuts of `the_initiation` and the
  disclaimer, with `the_initiation`'s cadence merged into flowing prose against
  its own `renderNote`, and "magnificent intelligence" trimmed to "intelligence"
- the footer's standing disclaimer — the crisis instruction with two of its
  three actions silently dropped

**Headings are deliberately outside the scan** (see above). So is everything
outside the public site: a future authoring or admin surface handling this text
is a different rule.

## Referential integrity

Beyond shape, the schemas assert four things structure alone cannot, each of
which otherwise fails far from its cause:

- `collection.suggestedOrder` is exactly the set of document ids — no ghost, no
  omission (an omitted document is simply never listed), no duplicate
- every module is listed by exactly one tier — no module unlisted, none listed
  twice within a tier or across two — and agrees with it about which
- within a module, no two phases share a number, and a phase tier only groups
  phases the module actually has
- `content.questionCount` matches the questions actually present, and they are
  numbered from one in order

## Resources — her videos, audio and articles, and her words on whatever is open

`seed-data/drafted/lelanea_resources.json` (seed) · `app_resource*` (served,
since t-87) · `lib/app/content/resources.ts` (schemas + selection) ·
`lib/app/content/resource-store.ts` (reads) · `app/api/v1/app/content/resources/`
(f-resources t-74; product description §6.1, §9). The drawer's content: what the
Curator agent surfaces and what is browsable directly.

**Keyed like the journey.** `videos[]`, `audio[]` and `articles[]` each carry what
the piece is for (`subtitle`) and where it belongs (`relatesTo`: a module id
such as `module_01_values`, or `journey`, `situations`, or `null` for a piece
that belongs to everything — never `default`, which the schema refuses on a
piece: it is the `words` fallback, and a piece tagged with it would show for
nothing). `words` is per key — a `quote` and a few short
`paragraphs` — with `default` required, because it is what every key without
words of its own reads. An article is a foundational document (`documentId`) or
a link (`href`), never both, as a union.

**An audio piece plays inline in its card (t-120).** A direct `https` link to an
`.mp3` or `.m4a` file (`lib/app/content/audio-hosts.ts`) is played by the
browser's own `<audio>` with the card's controls: play/pause, a progress bar,
elapsed and total time. Any other audio link is accepted too (owner ruling): an
episode page on a podcast site opens in a new tab, as every audio link did
before. So unlike a video, nothing is refused for its host. Each served piece
carries `player` (`src`, `type`), or `null` for a link that is not a file.
`preload="none"`, so nothing downloads until play; one thing plays at a time
(starting a piece or opening a video stops the rest, `media-playback.ts`, and
how a piece plays is `use-audio-playback.ts`, shared with the Invitation);
closing the drawer stops it. **Where a file can play from is the CSP's
`media-src`**, fixed at `'self' blob:` by Sunrise with no app seam (asked on
sunrise#841). So the API serves a player for a file on any origin (a native
client has no CSP), but the web drawer offers one only where the page may play
it (`canPlayInPage`: its own origin, or `AUDIO_MEDIA_ORIGINS`, empty today) and
shows a card that opens the link otherwise. When her audio host is chosen, its
origin goes into `AUDIO_MEDIA_ORIGINS` and into the policy, through that seam or
a fork fix recorded in `platform-divergences.md`, and the two must name the same
origins.

**A video plays in the page, from a host that can play it (t-119).** Where her
videos will be hosted is undecided, so `lib/app/content/video-hosts.ts` resolves
a link per host, and YouTube is the first. A video link being **set or
changed** must be one a host resolves (`videoLinkRefusal`), and is refused
otherwise with a message naming the hosts: in the admin's create, save and
restore, in an import's plan, and in the seed. A link carried unchanged is not
re-checked, so a video entered before t-119 is still served (with
`player: null`, which the drawer shows as a card that opens its link), still
exports, and can still have its title corrected. Each served video carries
`player` (`host`, the validated `id`, `thumbnailUrl`, `embedUrl`), so no client
parses links. The embed and the still are built from the validated id alone,
never from the stored link, which is the condition for allowing the player's
origin in `appFrameSrc` (`lib/app/csp.ts`: exactly
`https://www.youtube-nocookie.com`). A second host is an entry in
`video-hosts.ts` plus its player's origin there; see idea #41 on the Hub.

**"In her own words" means verbatim, and a test proves it.** Every `words`
entry cites its `source` — a foundational document id, or a step of the Values
module (`values_module.json`, release-2 content that is validated but not
otherwise served) — and `tests/unit/lib/app/content/resources.test.ts` asserts
the quote and every paragraph the seed writes occur character for character in
that source. An admin edit (t-91) is held to the same rule at the write: a
passage citing one of her documents must occur word for word in the document as
stored, or the save (and an import) is refused. A passage citing the Values
module cannot be checked at runtime, since that file is seed input with no
table yet, and the editor says so. A
tidied comma fails CI. Nothing in this file is drafted in her register: the
voice fingerprint's drafted-with-provenance precedent describes her voice,
whereas this is shown _as_ her words, so the two are held to different rules.
Passages are chosen so that none carries a merge field — the drawer substitutes
nothing.

**It ships as a draft.** `collection.provenance` (`status`,
`awaitingSignOffFrom`, `note`) is served, not withheld. Today: two passages the
builder picked from her material (values, from the "Centered Living" lesson; the
default, from the welcome statement) and **empty video, audio and article lists** — no
video or audio of hers exists yet and only she can say which pieces belong beside which
module. Her list is entered through the admin (see above). The working `notes`
are withheld, as every file's are.

| Function                                    | Returns                                                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `getResourcesLibrary()` (store)             | collection meta + provenance, every video, audio piece and article, every `words` entry                                            |
| `selectResourcesFor(key, { pin? })` (store) | her words on it, up to two videos, two audio pieces and three articles, the module's `title` and `tier`; `null` for an unknown key |
| `selectResources(library, modules, key, …)` | the same as a pure function of a library — what the store and the tests use                                                        |
| `buildResourcesFileSchema(known)`           | the file's strict schema, parameterised on the module and document ids its referential checks need                                 |

**The selection is the prototype's `pickFor`.** What belongs to the open thing
first, then what belongs to everything, capped at two videos, two audio pieces and three articles
("the drawer is for one thing at a time"); a key with no words of its own reads
`default`'s and says so (`wordsAreOwn: false`). `pin` puts one video, audio or article first in its list,
which is how a suggestion made in conversation opens the drawer on it (t-77).

**Slugs in, ids inside.** The shell asks by module slug (`values`), the library
keys by id (`module_01_values`); `moduleSlugFromId()` is the one rule between
them ([`journey.md`](./journey.md)). `/resources/:key` answers a 404 for a key
that is neither a module on the published structure nor one of the three fixed
keys — a typo and a module with nothing of its own must not look the same, so
the latter is a 200 with the default words.

Referential checks beyond the four above: every `relatesTo` and every `words`
key is a module id or a fixed key; every `documentId`, and every source that is
a document, resolves; ids are unique within each list.

## Editing her content in the admin

`/admin/app/content` (t-91, the "Content" item in the Lelanea nav) edits the four
collections above without a deploy: documents, journey text, discovery questions
and resources. Every field the seeds write can be viewed and edited, each item's
revisions are listed and any can be restored (as a new revision, never a
rewind), and each collection exports and imports as a file.

| Where                                                              | What                                                                         |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `lib/app/content/admin/{documents,journey,questions,resources}.ts` | the write services: lock, revision, guards, export, import                   |
| `lib/app/content/admin/keyed-import.ts`                            | the import planner, generalised from the slot taxonomy's (which now uses it) |
| `lib/app/content/content-files.ts`                                 | file → rows (the seed and the import) and rows → file (the export)           |
| `lib/app/content/admin/readers.ts`                                 | who reads each document, section key and collection                          |
| `app/api/v1/admin/app/content/[collection]/…`                      | nine routes over a registry (`registry.ts`), all `withAdminAuth`             |

**The rules, and where each is enforced:**

- **Every save names the revision it read** and is refused (409 `revision_moved`)
  if another landed first. The three collection rows, which have no history, are
  locked on `updatedAt`. A save that changes nothing writes nothing and is not
  audited. Every write that changed something is audited with `logAdminAction`.
- **Ids are never edited.** A document id is its API path and the gate's key, a
  module or tier id is the roster's, a resource id is what past suggestions name.
- **A document a surface renders is never deleted**: all seven are in
  `DOCUMENT_READERS`, and the refusal names the surfaces. Nor is one a
  resource opens (retired resources included), or one a key's words cite as
  their source (`sourceId` has no foreign key, and words citing a missing
  document leave the library unable to export, import or save them), whether
  by a delete or by an import that leaves it out; the refusal names the
  resources or the keys. A delete, like a save, names the revision it read
  (`?revision=`).
- **A section key code selects by cannot be removed or renamed** here
  (`SECTION_READERS`); renaming one is a code change to its reader. Nor can it
  be left without words, or without a heading where its reader shows one
  (`brokenSections`), and the refusal says what to put back. Any other key is
  free. `tests/unit/lib/app/content/admin/readers.test.ts` scans the code so a
  new reader cannot go unlisted.
- **The Disclaimer and the Terms mint a new version when their words change**,
  once the admin confirms it ([above](#editing-a-long-piece)). See [`gateway.md`](./gateway.md).
- **The journey is text only.** The roster owns structure, so nothing adds or
  removes a tier or module; clearing a module's subtitle is how its text is
  "removed". Every write re-registers the module definitions.
- **Questions keep their ids** and their numbers stay 1…N: removing one
  re-numbers the rest.
- **Resources are retired, never deleted** (`app_resource.retired`). A retired
  resource leaves the drawer, the list the AI is given and `suggest_resource`,
  and still resolves the chip of a suggestion already made
  (`getResourcesLibrary({ includeRetired: true })` in `loadLibraryForChips`).
  Bringing one back is checked as a save is: a resource whose module has left
  the journey since it was retired stays retired until it is edited.

**Export** writes the shape the seed reads, with only what is stored: the
source metadata a row does not hold (`sourceFile`, `reviewNotes`, her `app` and
`creator` blocks…) is left out, and the schemas make it optional for that
reason. A documents export carries every block's section key and every
document's own version, so it seeds exactly what it came from. **Import** is
preview (writes nothing), then apply, which re-plans inside its transaction and
refuses the whole file if any change is guarded. It **keeps what the file
leaves out** unless the admin ticks "Also remove what the file leaves out"
(t-100, the owner's ruling of 24 September 2026, the same shape t-92 gave the
voice and crisis imports). The flag travels with the preview and the apply, so
what was previewed is what applies. On screen, the file and the choices are held
while a preview or an apply runs, and a preview overtaken by a changed choice,
or by closing the bundle's dialog, is dropped when it arrives (t-203). A kept
item moves after the file's own, in
its stored order, so positions stay contiguous. With the box ticked, a document
is deleted (refused while anything reads it), a question is deleted, a
resource retires and a words key is deleted, as before. The journey cannot lose
anything: a file may leave tiers and modules out, and they are kept, but it
cannot move, add or renumber one, and with the box ticked a file missing any
of the roster is refused. Bodies over 1 MB are refused 413 before they are parsed. Imported
rows are `origin: admin` revisions. A fresh export re-imported plans nothing,
pinned per collection in `tests/unit/lib/app/content/admin/round-trip.test.ts`.

**An edit reaches every client on its next request.** Nothing caches content
server-side, and the public API's ETag covers each record's `revision`
(`tests/unit/lib/app/content/admin/edit-reaches-clients.test.ts`). The two
copies that are not read per request are the knowledge mirror, which every
documents write reconciles (again, if another save lands while it runs), and
the registered module definitions, re-registered by every journey write.

## Moving content between environments: the bundle

t-197. The admin can export any of the content sections as one file and import
that file into another environment's admin: **Export content** and **Import
content** on `/admin/app/content`. The sections are the four collections above,
plus the [words pages and emails own](#words-a-page-owns), the voice overlays, the golden set, the crisis resources and the data-slot
taxonomy, which each keep their own single-file export and import on their own
pages.

| Where                                           | What                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------ |
| `lib/app/content/bundle/format.ts`              | the file's shape, the section keys and order, the 10 MB cap; client-safe |
| `lib/app/content/bundle/sections.ts`            | each section's export, parse, write and after-commit work                |
| `lib/app/content/bundle/history.ts`             | each section's revisions, as an allowlist of content columns             |
| `lib/app/content/bundle/service.ts`             | export, preview and apply                                                |
| `app/api/v1/admin/app/content-bundle/…`         | `GET export`, `POST import/preview`, `POST import`, all `withAdminAuth`  |
| `components/app/admin/content/bundle-panel.tsx` | the two dialogs                                                          |

**A section of the bundle is that section's own export.** Each is built by the
function its own export route calls, so the two cannot drift
(`tests/unit/lib/app/content/bundle/content-bundle.test.ts` pins every section
byte for byte). A section with nothing stored is listed under `skipped` with its
export's reason; any other export refusal fails the bundle.

The header names the format and its version, when the bundle was exported, the
app and Daybreak versions that exported it, and whether it holds history. Not
the Sunrise version: `tests/unit/sunrise-version-disclosure.test.ts` (Sunrise's)
reviews every route that can reach `SUNRISE_VERSION`, and the other two already
name the build.

**Import writes through each section's own `write…Import`**, the body of its
single-file apply, given the bundle's transaction. So the planner, the
refusals, keep-by-default and "Also remove what the file leaves out" are the
same as a single-file import's, and imported rows are `origin: admin` revisions
by the admin who applied them. Every chosen section is written in **one
transaction**, in `CONTENT_BUNDLE_SECTIONS` order (data slots, documents,
pages, journey, questions, resources, voice overlays, golden set, crisis). If any
section refuses, the whole bundle is refused (409 `import_refused`, each
refusal led by its section's name) and nothing is written. Each section's
after-commit work (knowledge mirror, module definitions, data-slot re-syncs,
crisis cache) runs once the transaction has committed. A failure there is
logged and returned in `afterFailures`, and does not stop the others.

**Preview is the apply, rolled back.** It runs the same writes in a transaction
and throws to discard them. Planning each section against the rows as they
stand would get a bundle wrong: an article opening a document the same bundle
adds would preview as refused and then apply cleanly. For the same reason the
resources section parses its file inside the transaction (`parseResourcesFile(raw, tx)`):
its schema checks every article against the stored documents. Preview runs no
after-commit work.

**Owner rulings, 17 Dec 2026:**

- **History is an archive, never replayed.** "Include version history" adds
  each item's revisions (revision, origin, when, which fields, the content as
  it stood). Import ignores it and applies the current state. Revision numbers
  belong to each database, so replaying them would interleave two histories.
  The crisis resources have no revision rows, so they carry none.
- **A bundle import may be up to 10 MB** (`MAX_BUNDLE_BYTES`), refused with 413
  before it is parsed. Single-file imports stay at 1 MB.
- **A bundle may give the Disclaimer or the Terms a new version**, which asks
  everyone to agree again. The preview says so first, by name. Voice overlays
  and crisis resources that an import changes go back to draft, and so does the
  golden set when its title, locale or provenance change (a prompt change does
  not, as in its editor); the preview says that too.

**A bundle never carries a user id.** History is built from content columns
named in `history.ts`, never from the whole row, so `editorId`, `orgId` and the
generated ids stay behind. A column added to a revision table stays out until
it is named there. The test scans an export with history for the editor's id.

**Not in a bundle, on purpose:** the waitlist, journey records, conversations,
safety events and anything else holding personal data. Sunrise's orchestration
backup (`/admin/orchestration/backup`) covers agent configuration, not this
content, and the bundle neither uses nor wraps it.

**Exports and applies are both audited** (`app_content.bundle.export`,
`app_content.bundle.import`), unlike a single-section export: a bundle is how
content leaves one environment for another.

## Storage

Her foundational documents are in the database since t-86 (above). The trigger
decision A2 named for that move — "the first time content must change without a
deploy" — is the owner's 22 September 2026 ask that every seeded collection be
manageable from the admin. The rule for every collection is the journal decision
"Storage: relational is authoritative for every seeded collection; the vector
store indexes only her prose". The journey, the questions and the resources
followed in t-87, relational only and embedded nowhere, and the voice overlays
and the golden set's pointer in t-88. The function names were kept as the seam,
so callers changed only by becoming async and importing from the store.

**What is deliberately still a file, after t-88:** the voice fingerprint's
always-on core, which is a pure code projection onto an agent profile with no
editable surface yet (seed 003 reconciles it on every run), and the golden set's
prompts, which are an `AiDataset` the platform already owns. Both are seed
material read at seed time and never on a request. The seed-draft files
themselves stay in `seed-data/drafted/` and stay labelled as proposals: moving
words into a table does not sign them off, which is why every row t-88 writes is
`draft`.
