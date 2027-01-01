/**
 * Leaf-app CI declarations — RESERVED, empty by default.
 *
 * A leaf app (a fork of Daybreak) declares its **own** coverage exclusions,
 * whole-tree always-run tests and ownerless-surface exceptions here. Daybreak
 * keeps all three lists empty: this is the
 * leaf's CI seam, reserved so a leaf's entries merge cleanly on a Daybreak
 * upgrade — the CI analogue of `lib/app/leaf-bootstrap.ts`,
 * `lib/app/leaf-admin-nav.ts` and `lib/app/leaf-db-drift.ts`.
 *
 * ## Why this file exists at all
 *
 * Sunrise's seam (#759, `lib/app/ci.ts`) is built for **two** tiers — a platform
 * and a fork — and hands the fork one file to fill. Daybreak is the middle of
 * **three**, so `lib/app/ci.ts` is a surface Daybreak is supposed to keep empty
 * *for its own forks*. Filling it directly would put Daybreak's entries in the
 * file a leaf is invited to edit, and the two would collide on every upgrade —
 * precisely the conflict #759 removed one tier up.
 *
 * So `lib/app/ci.ts` becomes one of Daybreak's `lib/app/*` **bridges** (rostered
 * in CLAUDE.md's banner): it declares the
 * framework tier's entries and spreads these three lists after them. All three
 * are append-shaped, so the tiers compose rather than override — unlike
 * `lib/app/brand.ts`, where a leaf replaces Daybreak's value because brand
 * identity is single-valued.
 *
 * ## What your entries are judged by
 *
 * They are spread into `lib/app/ci.ts`, which is spread into Sunrise's own core
 * lists — so every guard Sunrise wrote over those lists judges your entries too,
 * in your checkout. A coverage entry needs a `reason` of at least 20 characters
 * and a pattern nothing else already declares. An always-run entry additionally
 * has to name a file that **exists**, be something the runner can pass to
 * `vitest` as an argument, and sit in a directory `vitest.config.ts` actually
 * collects (`tests/e2e/**` is excluded there, so a spec declared inside it would
 * pass every other check and then silently never run). An ownerless-surface
 * entry has to name a file that exists and still reads one of the three models
 * outside `lib/orchestration/access/`, carry a reason of at least 20
 * characters, and — if it is a `'known-gap'` — say what tracks the fix.
 *
 * See `lib/app/ci.ts` for the three worked examples and the types.
 */

// RELATIVE for the same reason as the import in `ci.ts` — this module is reached
// from `vitest.config.ts` at config-load time, before the `@/` alias exists.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- see above; the @/ alias does not exist at vitest config-load time.
import type { AppCoverageExclusion, AppAlwaysRunTest, AppOwnerlessSurfaceException } from './ci';

/** Coverage exclusions this LEAF adds. Daybreak ships this empty. */
export const leafCoverageExclusions: AppCoverageExclusion[] = [
  {
    // The leaf's smoke harnesses, the same tier as Sunrise's `scripts/smoke/`
    // and the same shape as its exclusion — the extglob spares any
    // `*-assertions.ts` a harness extracts, so pure logic pulled out of one
    // stays gated. Filled by §10 t-64, the first task to run the per-file gate
    // with one of these in its diff: `smoke-turn.ts` landed at 0% and the run
    // failed on a file vitest never executes.
    pattern: 'scripts/app/smoke-!(*-assertions).ts',
    reason:
      'standalone tsx entry points run by `npm run smoke:app-*` against a ' +
      'live server and the dev database (`.context/app/agent.md`, ' +
      '`safety.md`). Nothing imports them, so vitest never executes them and ' +
      'their coverage is structurally 0% — the per-file gate would fail every ' +
      'edit to one. Their proof is the smoke run itself, which each task ' +
      'names in its done-when.',
  },
];

/**
 * Whole-tree always-run tests this LEAF adds.
 *
 * Every entry here shares one property, and it is the only thing that earns a
 * place on this list: **the test's inputs are files rather than modules**, so no
 * import chain reaches it and `--changed` never selects it. The branch that
 * breaks each one is precisely the branch a scoped run would not have chosen.
 *
 * The first four lived in `scripts/ci/scoped-tests.ts` until Daybreak 0.3.0 — a
 * Sunrise-owned file, carried as Row 4 of `.context/app/platform-divergences.md`. The
 * seam arriving is what retired that row; the entries and their reasons did not
 * change.
 */
export const leafAlwaysRunTests: AppAlwaysRunTest[] = [
  {
    path: 'tests/unit/components/app/ui/tokens-only.test.ts',
    reason:
      'walks `components/app/ui/` off disk and fails on any colour literal, ' +
      'and separately checks that every `var(--color-…)` those components ' +
      'name is actually declared in a stylesheet. Both inputs are files, not ' +
      'modules: the change it exists to catch is a NEW component with a hex ' +
      'in it, or a token deleted from `app/brand-theme.css` — and neither ' +
      'reaches this test through any import chain. A branch touching only the ' +
      'stylesheet would not select it, which is exactly when a token ' +
      'disappears out from under a component that still references it.',
  },
  {
    path: 'tests/unit/app/public/authored-provenance.test.ts',
    reason:
      'reads every file under `app/(public)/` and `components/app/site/` off ' +
      "disk and fails if any of Lelañea Fulton's authored sentences — or a " +
      'trimmed cut of one — appears in the source. It imports only the ' +
      'content loader, so the module graph connects it to NOTHING it scans: a ' +
      'branch that retypes a sentence into a page edits that page and selects ' +
      'every test that imports it, which is not this one. That is the whole ' +
      'blind spot, and it is the exact change the guard exists to catch. It ' +
      'found four such violations already shipped when it was added. Named ' +
      '`.test.ts` because the file has no JSX — which is the correct name on ' +
      'its own merits. It was ALSO forced at the time by sunrise#763, and ' +
      'Daybreak 0.3.0 fixed that: validateAlwaysRun now matches ' +
      '`.(test|spec).[cm]?[jt]sx?`, so a `.test.tsx` entry is accepted. Do ' +
      'not split or rename a component test to get onto this list.',
  },
  {
    path: 'tests/unit/context/app-docs-paths.test.ts',
    reason:
      'checks that every repo path `.context/app/*.md` names still exists. Its ' +
      'inputs are files and it imports none of them, so BOTH branches that ' +
      'break it are invisible to a scoped run: one that renames a component ' +
      'reaches this through no module graph, and one that only edits markdown ' +
      'reaches it through none either. A doc pointing at a moved file is worse ' +
      'than no doc — it reads as authoritative — and nothing else in the suite ' +
      'can see it, since a rename fails type-check while its mention in prose ' +
      'fails nothing. §04 t-22, when `shell.md` arrived naming dozens of ' +
      'paths. `.test.ts` because it has no JSX. sunrise#763 also forced the ' +
      'suffix when this was written; Daybreak 0.3.0 fixed it, so `.tsx` is ' +
      'accepted now and no longer constrains the name.',
  },
  {
    path: 'tests/unit/app/shell-not-found-streaming.test.ts',
    reason:
      'asserts that no `loading` file and no `<Suspense>` wrapping ' +
      '`{children}` sits between the root and a page under `/app`. Next sets ' +
      'a 404 only on a response that has not begun streaming, so breaking ' +
      'either turns every mistyped URL under `/app` into a soft 200 with ' +
      'nothing else failing. Its inputs are files and it imports none of ' +
      'them: the branch that adds a loading state touches no module this ' +
      'would be selected by. Split out of `shell-not-found.test.tsx` in t-22 ' +
      'because validateAlwaysRun then rejected `.test.tsx` (sunrise#763). ' +
      'Daybreak 0.3.0 fixed that, so the split is no longer FORCED — it is ' +
      'kept because separating the file-scanning assertions from the render ' +
      'cases is worth keeping on its own. A future test needs no such split.',
  },
  {
    path: 'tests/unit/components/app/shell/chrome.test.tsx',
    reason:
      'scans every file in `components/app/shell/` for a hard-coded corner ' +
      'radius. Its inputs are the directory LISTING rather than any import, ' +
      'so a scoped run would select it only when a file it already covers ' +
      'changes — and the failure it exists to catch is a NEW control arriving ' +
      'with a radius of its own, which reaches this through no module graph at ' +
      'all. The four radii it replaced each looked deliberate alone; the owner ' +
      'saw them together as a shell that could not decide. t-43.',
  },
  {
    path: 'tests/unit/components/app/deprecated/archive.test.ts',
    reason:
      'reads every source file under `app/`, `components/`, `lib/` and `emails/` ' +
      'off disk, and lists `public/`, to keep the retired lotus (t-210) out of ' +
      'both. The file that would break it is one that starts importing the ' +
      'archive, or an image, and neither is in this test’s module graph.',
  },
  {
    path: 'tests/unit/lib/app/voice/upload-scope.test.ts',
    reason:
      'reads `prisma/schema/orchestration-knowledge.prisma` and every `.ts` ' +
      'under `lib/` and `app/` off disk, to pin the two things that decide where an ' +
      'uploaded document lands: the `@default` on ' +
      '`AiKnowledgeDocument.scope`, and the scope each ' +
      '`aiKnowledgeDocument.create` site writes. The SCHEMA half is why this ' +
      'is on the list — a Daybreak sync can change that one word with no diff ' +
      'in any TypeScript file, so no module graph connects it to anything, and ' +
      'every upload from `/admin/app/knowledge` would then land somewhere the ' +
      'designation table cannot see while the uploads themselves still ' +
      'succeed. (An omitted `scope` is NOT the risk — it defaults to `app` and ' +
      'shows up fine. /code-review pushed on this guard being too narrow; the ' +
      'schema settled which half was actually unpinned.) t-44.',
  },
  {
    path: 'tests/unit/lib/app/slots/taxonomy-store.test.ts',
    reason:
      'reads `prisma/schema/app.prisma` off disk to pin ' +
      '`SLOT_DEFINITION_FIELDS` against the authored columns of ' +
      '`AppSlotDefinition`. The SCHEMA half is why this is on the list: the ' +
      'branch that breaks it adds a column to the model and touches no ' +
      'TypeScript at all, so no module graph reaches this file and a scoped ' +
      'run would skip exactly the change it guards. What drift costs is not a ' +
      'crash — the seed writes a v1 revision whose `changedFields` omits the ' +
      'new column, and a later edit to that column writes NO revision, so a ' +
      'version of the wording exists that no captured answer can be read back ' +
      'against. The file’s other cases are module-reachable and would have ' +
      'been selected anyway; running them always costs a few hundred ' +
      'milliseconds. t-70.',
  },
  {
    path: 'tests/unit/lib/app/resource-vocabulary.test.ts',
    reason:
      'fails when the old words for resources come back anywhere we own: ' +
      'resources are videos, audio and articles (owner ruling, 24 Sept 2026). ' +
      'It reads the tree off disk and imports none of it, so the branch that ' +
      'reintroduces a word in a comment, a doc or a new component reaches it ' +
      'through no module graph.',
  },
  {
    path: 'tests/unit/components/app/member-words.test.ts',
    reason:
      'fails when a string a member could be shown says "Onboarding": they meet ' +
      '"Self-Inquiry" (f-introduction t-207). It reads the components, pages and ' +
      'emails off disk and imports none of them, so a new component with the old ' +
      'word on it is invisible to a scoped run.',
  },
  {
    path: 'tests/unit/lib/app/modules/client-safe.test.ts',
    reason:
      'fails when lib/app/modules/definitions.ts, which client components ' +
      'import, reaches the database client at runtime: pg in the browser ' +
      'bundle breaks every admin content page. It reads the import graph off ' +
      'disk rather than importing it, so a branch that adds a server import ' +
      'anywhere down that graph reaches it through no module graph. t-101.',
  },
  {
    path: 'tests/unit/lib/app/org-id-check-roster.test.ts',
    reason:
      'fails when an app_* model with orgId is missing from ' +
      'APP_ORG_OWNED_TABLES, whose CHECK the drift check probes: a table ' +
      'without it accepts rows no org can see and no per-org key catches ' +
      '(t-115). It reads the tenant-owned roster from the generated client ' +
      '(run prisma generate after a schema edit), which no module graph ' +
      'from the branch that adds a model reaches.',
  },
  {
    path: 'tests/unit/lib/app/memory/index-boundary.test.ts',
    reason:
      'fails when any file outside `lib/app/memory/memory-index.ts` reads or ' +
      'writes the memory index table (f-memory t-129). It reads the tree off ' +
      'disk and imports none of it, so the branch that adds a second reader, ' +
      'a new route, a new job or a script, reaches it through no module graph. ' +
      'One reader is what keeps the index swappable for daybreak#287, and what ' +
      'keeps every read of it per person.',
  },
  {
    path: 'tests/unit/app/api/v1/app/gate-coverage.test.ts',
    reason:
      'reads every `route.ts` under `app/api/v1/app/` off disk and fails on ' +
      'any exported method that is neither wrapped in `withGatedAuth` nor ' +
      'listed as exempt with a reason (t-159). The change it exists to catch ' +
      'is a NEW route that forgot the gate, and that route imports nothing ' +
      'this test imports — so the branch that adds it would never select it.',
  },
];

/**
 * Files this LEAF allows to read `AiWorkflowExecution`, `AiConversation` or
 * `AiMessage` outside the access helpers. A file that starts to should import
 * the helper first, and land here only when the helper cannot express it.
 */
export const leafOwnerlessSurfaceExceptions: AppOwnerlessSurfaceException[] = [
  {
    path: 'lib/app/agent/turn-record.ts',
    disposition: 'by-design',
    reason:
      'the turn record reads two message rows of ONE turn — the reply it ' +
      'links at completion and replays later — on behalf of the member who took ' +
      'it. It runs inside the facilitation turn hook, which is handed a user id ' +
      'and no session, so `conversationVisibilityWhere` has nothing to take. ' +
      'Both reads name the conversation the platform reported for this turn AND ' +
      '`conversation: { userId }` of the turn row, so they can only ever match ' +
      'that member’s own messages — never an ownerless or shared thread, which ' +
      'is the set the helper exists to decide about. §08 t-54.',
  },
  {
    path: 'lib/app/agent/metering.ts',
    disposition: 'by-design',
    reason:
      'the meter joins the conversation table only to SEAT a cost row written before ' +
      'rows were tagged: it reads `contextType` and `contextId` of the ' +
      'conversation a cost row already points at, and nothing else — no ' +
      'message, no title, no other column. Which rows are read is decided on ' +
      'the COST LOG: a member route passes its own session id and the SQL ' +
      'filters `ai_cost_log.userId` on it; the only callers passing none are ' +
      'behind `withAdminAuth`. The access helper answers "which conversations ' +
      'may this caller see", which is not the question — the caller never sees ' +
      'the conversation, only the seat label of their own spend. §08 t-56.',
  },
  {
    path: 'lib/app/conversation/opening.ts',
    disposition: 'by-design',
    reason:
      'whether a member has said anything on the facilitator seat, before the AI ' +
      'opens the conversation for them: one `findFirst` for a user-role message in ' +
      'a facilitation conversation whose `userId` is the member — selecting only ' +
      'the id, never a word. Called from the opening route with the session’s own ' +
      'user, and from the transcript read the same way; the question is about the ' +
      'member’s own rows only, so an ownerless or shared thread matching nothing ' +
      'is the right answer, not a gap. f-onboarding t-122.',
  },
  {
    path: 'lib/app/conversation/recap.ts',
    disposition: 'by-design',
    reason:
      'the session recap reads the member’s OWN messages twice (f-recap t-142): ' +
      'whether they have said anything on the facilitator seat since this session ' +
      'began (a `findFirst` selecting only the id), and the words of their own ' +
      'turns from the session it looks back to, found by the turn rows’ ' +
      '`userMessageId` under `userId` and joined with `conversation: { userId }`. ' +
      'Both take the user id from the session of the route that calls them, ' +
      'and are about the member’s own rows only, so an ownerless or shared ' +
      'thread matching nothing is the right answer. `conversationVisibilityWhere` ' +
      'answers who may SEE a thread; quoting someone their own words back must ' +
      'be narrower than that, the owner alone.',
  },
  {
    path: 'lib/app/journey-record/synopsis/material.ts',
    disposition: 'by-design',
    reason:
      'drafting a session’s synopsis reads the member’s OWN messages from that ' +
      'session (f-journey-record t-146): the turn rows stamped with it, under ' +
      '`userId`, give the message ids, and the read joins `conversation: { userId }`. ' +
      'The user id is the one whose session just closed, handed over by the ' +
      'arrival that closed it; no caller asks to see anything. The words go to ' +
      'the synopsis seat’s model, so the read must be narrower than who may SEE a ' +
      'thread: the owner alone, and an ownerless or shared thread matching ' +
      'nothing is the right answer.',
  },
  {
    path: 'lib/app/memory/delete-turns.ts',
    disposition: 'by-design',
    reason:
      'deleting the person’s turns (an exchange, f-memory t-127; the recap that ' +
      'looked back on one, f-recap t-151) reads the messages of their OWN turns, and ' +
      'their own conversation row, to delete them. The turns are ' +
      'first read by `userId` from the session, every message read and delete ' +
      'carries `conversation: { userId }`, and the conversation read and update ' +
      'carry `userId` — so they can only ever match the member’s own rows, never an ' +
      'ownerless or shared thread. `conversationVisibilityWhere` answers who may ' +
      'SEE a thread; a deletion must be narrower than that, the owner alone.',
  },
  {
    path: 'lib/app/memory/delete-conversation.ts',
    disposition: 'by-design',
    reason:
      'forgetting a deleted conversation reads the conversation table only to ask ' +
      'whether ids still EXIST (f-memory t-128): it selects `id` and nothing else, ' +
      'and acts only on the ids that are gone. No row is returned to anyone. The ' +
      'callers are the person’s own delete route, after it has checked ownership ' +
      'and deleted, and the org-scoped sweep job, which has no caller to scope ' +
      'to. `conversationVisibilityWhere` answers who may SEE a thread; an ' +
      'existence check must see every thread, or it would take a live one it ' +
      'could not see for a deleted one and forget what its turns wrote. So it ' +
      'runs in the system scope, past row-level security, and fails closed.',
  },
  {
    path: 'lib/app/memory/memory-index.ts',
    disposition: 'by-design',
    reason:
      'the memory index reads the caller’s OWN messages to embed them and, on a ' +
      'search, to return their words (f-memory t-129). Every read joins the ' +
      'message to its conversation and requires `c."userId"` to be the person ' +
      'the caller names from its own context (the turn, the session), and the ' +
      'index rows carry the same `userId`, so a read can only ever match that ' +
      'member’s own messages, never an ownerless or shared thread. The backfill ' +
      'reads across one org’s seat conversations and indexes each message ' +
      'under the conversation’s own owner, which is the same rule.',
  },
  {
    path: 'lib/app/memory/stored-results.ts',
    disposition: 'by-design',
    reason:
      'clearing what a memory search left in the conversation overwrites the ' +
      'person’s OWN stored `search_person_memory` results when they delete ' +
      'something (f-memory t-130). The one write carries `conversation: { userId }` ' +
      'of the person whose deletion it runs inside (a note, an exchange, a ' +
      'conversation), and reads nothing back — so it can only ever match that ' +
      'member’s own messages, never an ownerless or shared thread. ' +
      '`conversationVisibilityWhere` answers who may SEE a thread; clearing must ' +
      'be narrower than that, the owner alone.',
  },
  {
    path: 'lib/app/voice/leaning-proposals.ts',
    disposition: 'by-design',
    reason:
      'reads the stored tool trace of ONE message: the reply of the person’s own ' +
      'previous turn on the seat, to check a `set_leaning` "agreed" against the ' +
      'proposal that reply made (f-leanings t-137). It runs inside a capability ' +
      'call and the context contributor, which carry a user id and no session, ' +
      'so `conversationVisibilityWhere` has nothing to take. The read names the ' +
      'turn row’s own `assistantMessageId` AND `conversation: { userId }`, so it ' +
      'can only ever match that member’s own message, never an ownerless or ' +
      'shared thread — the same shape as `turn-record.ts` above.',
  },
];
