# CLAUDE.md

> ## ⚠️ This is Lelanea — a leaf app on Daybreak. Read this first.
>
> This repository is **Lelanea**, an application built **on** the Daybreak
> framework (`human-centric-engineering/daybreak`), which is itself built on the
> Sunrise platform (`human-centric-engineering/sunrise`). Lelanea was cut from
> Daybreak `daybreak-v0.2.0` and is currently synced to **`daybreak-v0.11.0`**
> (Sunrise 0.18.0).
>
> **You are building an app. You are not developing Daybreak, and you are not
> developing Sunrise.** Everything below this banner is **Sunrise's own platform
> documentation**. Its guidance about how the codebase works still applies — but
> the _maintainer_ workflows in it belong to the tier that owns them: cutting
> Sunrise releases, "CHANGELOG follows the public surface", and `VERSIONING.md`
> describe how the **platform** is maintained upstream. Here you consume both
> tiers; you version and release neither.
>
> ### The golden rule: fill the `leaf-*` seams; don't edit the tiers above you.
>
> Every Daybreak- or Sunrise-owned file you edit becomes a merge conflict on the
> next sync. Prefer adding new files and using the designed seams. The canonical
> guide is
> [`.context/framework/building-on-daybreak.md`](./.context/framework/building-on-daybreak.md)
> — read it before your first change. [`CUSTOMIZATION.md`](./CUSTOMIZATION.md)
> describes the platform underneath and still applies.
>
> ### Daybreak is the scaffolding: build Lelanea out of its elements
>
> Owner ruling, 25 Sept 2026. Daybreak is not an upstream to route around; it is
> what this app is made of. Its **modules, module config, data slots, agent
> seats, capabilities, knowledge scopes, facilitation maps and journeys** are
> integral parts of Lelanea, used the way Daybreak's ethos dictates. Before
> designing a feature, name the Daybreak element each part of it is. **Content
> that belongs to a module is owned by that module and visible in its area**
> (Framework → Modules → the module): that is what modules are for. A parallel
> `app_…` table, an app-only admin page, or a seam carried around Daybreak for
> something one of its elements already models is the anti-pattern. When an
> element does not fit, raise it with the owner and Daybreak first. **Extend
> Daybreak; never edit its files:** register modules, slots and config through
> its public API from our own files, call its services, fill its `leaf-*`
> seams. A missing extension point is an issue on `daybreak`, not an edit, and
> a new divergence needs the owner's explicit ruling. See
> [`.context/app/building-with-daybreak.md`](./.context/app/building-with-daybreak.md).
>
> ### Three tiers
>
> ```
> Sunrise      the platform   — auth, API conventions, orchestration, security middleware
>   └── Daybreak   the framework  — modules, facilitation maps, journeys, slots, guidance
>         └── Lelanea    the leaf   — this repo, our product
> ```
>
> **Lelanea-owned (edit these freely):**
>
> - The eleven `lib/app/leaf-*.ts` seams — `leaf-bootstrap.ts`, `leaf-admin-nav.ts`,
>   `leaf-db-drift.ts`, `leaf-data-export.ts`, `leaf-org-export.ts`, `leaf-brand.ts`,
>   `leaf-ci.ts`, `leaf-platform-agents.ts`, `leaf-owner-classification.ts`,
>   `leaf-capability-seed-pairs.ts`, `leaf-erasure.ts`
> - Every other `lib/app/*` file Daybreak keeps empty for us (`capabilities.ts`,
>   `context-contributors.ts`, `env.ts`, `rate-limit.ts`, `public-nav.ts`,
>   `protected-nav.ts`, `auth-landing.ts`, `emails.ts`, `csp.ts`, `jobs.ts`,
>   `user-created.ts`, `provider-credentials.ts`, …)
> - `prisma/schema/app.prisma` (models with `@@map("app_…")`) + `app_…` migrations
> - **`.context/app/`** — our documentation tree · `components/app/**` — our components
> - `app/brand-theme.css`, and our identity: `package.json`, `README.md`, `.env*`
> - New files anywhere: pages in a route group, routes under `app/api/v1/`, `lib/` modules
>
> **The eleven bridges — DO NOT FILL. Fill the `leaf-*` file each delegates to:**
>
> | Fill this (ours)                        | NOT this (Daybreak's)      |
> | --------------------------------------- | -------------------------- |
> | `lib/app/leaf-bootstrap.ts`             | `bootstrap.ts`             |
> | `lib/app/leaf-admin-nav.ts`             | `admin-nav.ts`             |
> | `lib/app/leaf-data-export.ts`           | `data-export.ts`           |
> | `lib/app/leaf-org-export.ts`            | `org-export.ts`            |
> | `lib/app/leaf-brand.ts`                 | `brand.ts`                 |
> | `lib/app/leaf-db-drift.ts`              | `db-drift.ts`              |
> | `lib/app/leaf-ci.ts`                    | `ci.ts`                    |
> | `lib/app/leaf-platform-agents.ts`       | `platform-agents.ts`       |
> | `lib/app/leaf-owner-classification.ts`  | `owner-classification.ts`  |
> | `lib/app/leaf-capability-seed-pairs.ts` | `capability-seed-pairs.ts` |
> | `lib/app/leaf-erasure.ts`               | `erasure.ts`               |
>
> **This table is the roster — count bridges here, never from an ordinal in a
> docblock.** Daybreak fills all eleven; a file joining the list is a breaking change
> and is called out in its changelog.
>
> Each bridge runs Daybreak's registration and then calls our hook. Filling a
> bridge directly collides with Daybreak on the next merge — and in the
> `data-export.ts` case, resolving that conflict the obvious way **silently drops
> the framework's tables from every GDPR subject-access export**.
>
> **Daybreak-owned (do NOT edit; it merges through):**
>
> - `lib/framework/`, `components/framework/`, `prisma/schema/framework-*.prisma`
> - **`.context/framework/`** — including its `CHANGELOG.md`, `VERSIONING.md` and
>   planning board. That board tracks **Daybreak's** work, not ours; ours goes in
>   `.context/app/`.
> - `lib/daybreak-version.ts`, and the eleven `lib/app/*` bridges above
>
> **Sunrise-owned (do NOT edit; extend through a seam):**
>
> - Core `lib/` utilities, core `app/api/v1` routes, core `components/`, the
>   security / rate-limit middleware (`proxy.ts`, `lib/security/**`)
> - `lib/sunrise-version.ts`, `VERSIONING.md`, `CHANGELOG.md`, `CUSTOMIZATION.md`,
>   and `.context/**` **except `.context/framework/` and `.context/app/`**
> - This `CLAUDE.md` **below the banner** — keep Lelanea-specific instructions in
>   this banner or in [`.context/app/`](./.context/app/), so upstream edits merge cleanly
> - If you genuinely must change platform behaviour and no seam exists, keep the
>   edit minimal, cite the upstream issue at the site, and add a follow-up rather
>   than rewriting the file — a one-line "keep mine" is a cheap merge
>
> ### Version model
>
> Three versions, three owners, and **only the first is ours**:
>
> | Constant                              | Is                    | We set it                 |
> | ------------------------------------- | --------------------- | ------------------------- |
> | `package.json` → `lib/app-version.ts` | **Lelanea's** version | yes                       |
> | `lib/daybreak-version.ts`             | the framework version | never — it merges through |
> | `lib/sunrise-version.ts`              | the platform version  | never — it merges through |
>
> Editing either of the last two makes this app claim a version it isn't running,
> which is worse than no answer. Only `version` is on the unauthenticated
> `GET /api/health`; the other two are on `GET /api/v1/admin/stats` behind
> `withAdminAuth`, and all three render on `/admin/overview`.
>
> ### Syncing Daybreak
>
> **Three remotes, and only `origin` accepts a push.** `daybreak` and `sunrise`
> are read-only upstreams — their push URLs are deliberately set to an invalid
> string, so a mistyped `git push daybreak` fails loudly instead of trying. The
> `sunrise` one is for reading, ancestry checks and **ownership checks** (below);
> it is never a merge source.
>
> If a fresh clone is missing them, restore with:
>
> ```bash
> git remote add daybreak git@github.com:human-centric-engineering/daybreak.git
> git remote add sunrise  git@github.com:human-centric-engineering/sunrise.git
> git remote set-url --push daybreak DISABLED_read_only_upstream
> git remote set-url --push sunrise  DISABLED_read_only_upstream
> git fetch daybreak --tags && git fetch sunrise --tags
> ```
>
> The sync itself:
>
> ```bash
> git fetch daybreak --tags
> git merge daybreak-vX.Y.Z        # the next tag; tags are prefixed `daybreak-v`
> npm install && npm run db:migrate:status && npm run db:migrate:dev
> npm run db:drift-check
> ```
>
> **Read [`.context/framework/CHANGELOG.md`](./.context/framework/CHANGELOG.md)
> BEFORE merging, not after** — a seam changing hands is a breaking change and is
> called out there.
>
> **Never merge Sunrise directly**, however tempting. Daybreak carries Sunrise
> through along with the reconciliation each platform sync required; merging
> Sunrise yourself means solving that work a second time, differently, and then
> conflicting with Daybreak's version of it on the next merge. Wait for the
> Daybreak release, or ask Daybreak to sync. The `sunrise` remote exists for
> reading and for ancestry checks only.
>
> **Merge the sync PR with a merge commit — never squash.** Squashing keeps every
> file but drops the second parent, silently resetting the merge base so the next
> sync replays the whole range and re-conflicts everything already resolved by
> hand. Nothing errors and nothing logs; the bill arrives months later.
> `Fork Sync Integrity` watches for it on push to `main`.
>
> ### Filing an issue: work out which tier OWNS the file first
>
> **An issue goes to the repo that can actually change the file — not the repo
> you are standing in, and not the nearest tier up.** A Sunrise-owned file
> reported on Daybreak is a ticket Daybreak cannot action: fixing it would mean
> editing a file Daybreak does not own, which is the same rule that binds us. It
> sits open, the real owner never sees it, and the defect ships to every fork.
>
> All three tiers now have remote-tracking refs, so ownership is a lookup rather
> than a guess. Compare the blob at one path across all three — **brace the
> variable; a bare `$r:path` is a zsh modifier, not a path, and silently
> resolves to nothing.** And keep `--multiple`: without it git reads the second
> name as a _ref_ of the first remote, the fetch fails, and the loop below still
> prints blob ids — from whatever was fetched last:
>
> ```bash
> git fetch --multiple daybreak sunrise --quiet
> F=hooks/use-theme.tsx
> for r in sunrise/main daybreak/main HEAD; do
>   printf '%-16s %s\n' "$r" \
>     "$(git rev-parse --verify --short "${r}:$F" 2>/dev/null || echo '(absent)')"
> done
> ```
>
> | What you see                                                     | Owner                                      | File it on            |
> | ---------------------------------------------------------------- | ------------------------------------------ | --------------------- |
> | Sunrise and Daybreak blobs **match**                             | Sunrise                                    | `sunrise`             |
> | Blobs differ, but the defect is in **Sunrise's copy too**        | Sunrise — note the divergence in the issue | `sunrise`             |
> | Blobs differ and the defect is **only** in Daybreak's divergence | Daybreak                                   | `daybreak`            |
> | Absent from Sunrise, present in Daybreak                         | Daybreak                                   | `daybreak`            |
> | Absent from both                                                 | ours                                       | nothing — fix it here |
>
> A third blob for `HEAD` that differs from both usually means we already carry a
> fix; check `.context/app/platform-divergences.md` before writing the issue, and say so
> in it.
>
> **Downstream divergence does not transfer ownership.** _"Daybreak carries its
> own copy of this file, so I'll file it there"_ is the trap. If the defect is in
> Sunrise's copy as well, the fix has to land in Sunrise or every other fork
> keeps it — and Daybreak's next sync re-conflicts with whatever it patched
> locally.
>
> **Search the target repo before filing.** These are found by whoever merges
> next, so the same defect is often already open a tier up. If it is, add your
> evidence as a comment there rather than filing a duplicate.
>
> Sunrise labels this class `upstream-gap` ("Gap surfaced building a fork").
> When re-routing, cross-reference both ways: link the new issue from the old,
> and name the original in the new one.
>
> Worked example, both mis-filed on Daybreak and re-routed: `daybreak#236` →
> `sunrise#756` (blobs identical, so Daybreak could not have fixed it), and
> `daybreak#237` → already open as `sunrise#702` (Daybreak had diverged, but the
> defect was in Sunrise's copy too).
>
> ### The app is Lelanea; the person is Lelañea
>
> Owner ruling, 19 Nov 2026. The product, and the AI that speaks in it, is
> **Lelanea** with a plain n: "Lelanea's notes", "Lelanea's replies". The
> person keeps the ñ: **Lelañea Fulton**, and "Lelañea" wherever the words are
> about her (her writing, her videos, audio and articles, her voice and the
> bounds she keeps on it, what she believes).
> Code markers are `LELANEA`. Existing databases were moved by
> `20261119100000_app_name_lelanea`.
>
> ### Resources are videos, audio and articles — never "films"
>
> In every string, comment, test name, doc, prompt and tool description. The
> stored kinds are `video`, `audio` and `article` (`RESOURCE_KINDS`,
> `lib/app/content/resource-view.ts`).
> `tests/unit/lib/app/resource-vocabulary.test.ts` (always-run) fails the build
> if the old words come back; never loosen it to make a change pass.
> **"Readings" is allowed in a sentence** (owner ruling, 31 Dec 2026): the Heart
> page says "These readings are always available to you in Resources." A stored
> kind is never called that.
>
> ### A change existing databases need ships as a migration
>
> Editing seed content (`content/*.json`, a seed unit) reaches only a database
> that was never seeded: our operator-owned units write once, and production
> runs the seeder only when someone asks it to. Migrations run before every
> deploy starts the app. So data that dev, preview or production must pick up
> without a reset goes in an `app_…` migration too, never a manual post-deploy
> step. How to write one: [`.context/app/database-changes.md`](./.context/app/database-changes.md).
>
> ### Two tests that are adjusted here on purpose
>
> Both assert a property a leaf is _supposed_ to violate. They are already
> adjusted; **do not "restore" them** on a sync.
>
> - `tests/unit/lib/daybreak-version.test.ts` — the `DAYBREAK_VERSION ===
package.json.version` parity case is **removed**, with the reasoning recorded
>   in place. Our version and the framework's are meant to diverge.
> - `tests/unit/lib/app/defaults.test.ts` — **three rows are pinned** rather than
>   deleted, so every seam still left empty keeps its protection:
>   `lib/app/leaf-brand.ts` (our brand values), `lib/app/leaf-ci.ts` (our five
>   always-run tests), and the `lib/app/ci.ts` **bridge** row, which asserts
>   Daybreak's entries followed by ours. Pin the bridge row too whenever you fill
>   a leaf seam it spreads: it is the only row that proves the bridge still
>   reaches the seam, and without it the spread could be dropped while the seam's
>   own row still passed. Update them whenever the seam they pin changes.
>
> ### The section immediately below this banner is also Lelanea's
>
> It is emitted by the Hub (`get_project_bootstrap`) and points at the process
> HCE actually works to, which is served from the Hub rather than copied here.
> Like this banner it sits **above** Sunrise's own documentation so an upstream
> `CLAUDE.md` change merges cleanly beneath it. Regenerate it rather than
> editing it by hand.
>
> **It is the only Hub block in this file, on purpose.** Daybreak commits its own
> block (slug `daybreak`) under "HCE Hub coordination (optional)", and its 0.8.0
> changelog tells a leaf to replace it. We removed it on the 0.9.0 sync (t-174)
> rather than leave a second block naming Daybreak as "this project". If a sync
> brings it back as a conflict, keep the deletion. Never claim, plan or ship our
> work against Daybreak's (or Sunrise's) Hub project.

<!-- hce-hub:bootstrap — regenerate with the Hub's `get_project_bootstrap` tool and replace everything between these markers -->

## This project is coordinated through the HCE Hub

**Lelañea** · slug `lelanea` · project id `cmtslgpak000e04l1ouvzna2z` · host platform: Daybreak

The Hub is this project's **system of record** for planning and delivery.
Claiming, planning, starting, completing and shipping are Hub tool calls over
MCP — not files in this repo. If you do not already know what you are picking
up, start with `next_task`. Your client's tool list is the current set;
`model.verbs` in the core process groups them by what they are for.

If those tools are not in your tool list at all, this repo's MCP config is
missing or its key is wrong. Fix that before planning anything, rather than
working around it.

### Read the process from the Hub before you start work of any kind

**This block is a pointer. It is not the process, and it is not a summary of
one.** It carries this project's identity, where the process lives, and the
little that has to survive the Hub being unreachable — nothing else. Working
from this block alone means working without the rules it does not contain.

So read the tiers below before you plan, size, **or start building** — most
sessions do the last of those without doing the first two. What the Hub serves
is the current version; this repo deliberately does not restate it, because a
copy is the thing that goes stale.

- `hub://process/core` · HCE process — core. **Read its `read.judgement` section first.**
- `hub://process/daybreak-app` · HCE process — building on Daybreak.
- `hub://process/release` · HCE process — releases.

Only when you are asked to set up, plan or run a cloud batch, read one more: `hub://process/cloud-batch` · HCE process — running a batch through cloud sessions.

Only when you are asked to go through what waits on someone, read one more: `hub://process/walkthrough` · HCE process — going through what waits on a person.

Every rule is addressable by the id printed beside its heading (`fp1`,
`flow.gates`, `read.judgement`). Cite them by id rather than re-explaining
them.

### Where work that belongs to no feature goes

This project's standing features. What each one holds, and the test for
choosing between them, is `model.standing` in the core process.

- **Upstream** · §20 `f-upstream`
- **Housekeeping** · §21 `f-housekeeping`

### The shape, if the Hub is unreachable

Five lines, duplicated here on purpose because they almost never change:

1. **Claim** the feature before working it — ownership is a feature-level thing.
2. **Reconcile** the plan against the actual tree before sizing anything.
3. **Plan** it into tasks, each with a done-when provable _at merge_.
4. **Build**, look at it yourself, then run the gates, and open the PR last.
5. **Close out** the feature — a decision is recorded when it stops moving: planning rulings at planning, task decisions at that task's merge, very few at ship.

### Gates

In this order. Read **exit codes**, not piped output — a pipeline that swallows
a failure reports success.

1. `/pre-pr` — this repo's own checklist (`npm run validate` plus a scoped
   test run and the anti-pattern scans).
2. `/security-review`
3. `/code-review`
4. `npm run format`

**The commands are here; the rules about running them are not.** What to do
with a finding, when to stop reviewing, and what must never be amended are in
`flow.gates` and `flow.review-rounds`.

<!-- /hce-hub:bootstrap -->

Instructions for Claude Code when working in this repository.

## Project Overview

**Sunrise** is a production-ready Next.js 16 starter template with App Router, PostgreSQL/Prisma, better-auth, and Docker deployment. Optimized for AI-assisted development.

**Stack versions (breaking changes from prior versions — use MCP/Context7 for current docs):**

- **Next.js 16** — not 14/15 (new APIs, Cache Components)
- **React 19** — not 18 (new hooks, Server Components patterns)
- **Prisma 7** — not 5/6 (new client API)
- **Tailwind 4** — not 3 (completely different config, new syntax)

## Critical Rules

**These override defaults. Follow exactly.**

### Type Safety

- **Never use `as` on external data** (API responses, user input, env vars) — validate with Zod first
- **No `any` types** — use proper typing or `unknown` with type guards
- **Validate at boundaries** — all user input through Zod schemas

### Code Quality

- **Use `logger` not `console`** — structured logging from `@/lib/logging` for all production code
- **Search before creating** — check `lib/` for existing utilities before writing new ones
- **Keep it simple** — no features, refactoring, or "improvements" beyond what's requested

### Security

- **Rate limiting is automatic** — section caps are enforced by `proxy.ts` via the policy table at `lib/security/rate-limit-policy.ts`. New `/api/v1/**` routes inherit 100/min keyed on session-user with no handler work. Add per-flow sub-caps inside handlers only for expensive sub-flows (chat-stream, audio, image, upload, contact, etc.). Do not call section limiters (`adminLimiter`, `apiLimiter`, `authLimiter`) directly from route handlers — the middleware already did. See [`.context/security/rate-limiting.md`](./.context/security/rate-limiting.md).
- **Use auth guards** — `withAuth()`, `withAdminAuth()` from `lib/auth/guards.ts`
- **Run `/security-review`** before merging feature branches

### Architecture

- **API-first** — implement API endpoints before UI; every capability must be API-accessible
- **Server components by default** — add `'use client'` only when needed
- **No N+1 client-side fetches** — list/table pages get all data from a single enriched list endpoint; never fire per-row API calls in `useEffect`
- **Contextual help on form fields** — every non-trivial form field gets a `<FieldHelp>` ⓘ popover; see `.context/ui/contextual-help.md`
- **New `User` relations need an `onDelete` policy _and_ an export disposition** — any new model with a `userId`/`createdBy` FK must (1) declare `onDelete: Cascade` (personal data) or `onDelete: SetNull` (retained config/audit, FK nullable) — omitting it defaults to `Restrict` and silently breaks GDPR erasure; and (2) be added to `SUBJECT_DATA_SOURCES` in `lib/privacy/export-sources.ts`, which decides what a data subject receives from it. The second is enforced — `tests/unit/lib/privacy/export-sources.test.ts` parses the schema and fails until the model is listed. **Never delete a row from that manifest to make the test pass**; that ships a silently short answer to a data subject. A file that writes a column erasure scrubs in place must declare how it knows its copy is stale in `STALE_WRITERS` (`lib/privacy/stale-writers.ts`; forks use `registerStaleWriter()`), enforced the same way by `tests/unit/lib/privacy/stale-writers.test.ts` — and the same never-delete rule applies. Never call `prisma.user.delete()` directly — route account deletion through `requestUserErasure()` (which records it, then runs `eraseUser()`), and subject access through `exportUserData()`. See `.context/privacy/data-erasure.md` and `.context/privacy/data-export.md`.
- **In a fork, every edit to a file an upstream tier owns (Sunrise, or a framework you build on) gets a divergence-ledger row in the same PR** — the ledger is `.context/app/platform-divergences.md` in a leaf fork, including a leaf on a framework, and `.context/framework/platform-divergences.md` in a framework-tier fork. A leaf on a framework never writes the framework's ledger, which arrives with the framework. Create yours on the first such edit if it does not exist, and read it before resolving any conflict in an upstream sync. The row shape and the sync steps that retire rows are in [`CUSTOMIZATION.md`](./CUSTOMIZATION.md#the-divergence-ledger). Filling a `lib/app/*` scaffold your upstream shipped empty is not a divergence; on a leaf built on a framework, editing a scaffold the framework filled is. Sunrise itself has no upstream and creates neither file.
- **`CHANGELOG.md` follows the public surface** — when a PR adds, removes, or changes a named seam, a documented public API, or a published Prisma model interface (see [`VERSIONING.md`](./VERSIONING.md#public-surface-contract-tight-definition)), append a bullet to `CHANGELOG.md`'s `## [Unreleased]` section as part of the same PR using [Keep-a-Changelog](https://keepachangelog.com/en/1.1.0/) categories (Added / Changed / Deprecated / Removed / Fixed / Security). PRs that don't touch the public surface (internal refactors, tests, docs, chores) deliberately do **not** belong in the CHANGELOG — adding noise dilutes the signal forks rely on. `/pre-pr` step 5d flags public-surface diffs that omit a CHANGELOG entry.

## MCP Integration

### Next.js DevTools (Required)

**Always call `mcp__next-devtools__init` first** — do this without asking when starting work.

Use for: diagnostics, route inspection, runtime errors, browser automation, Next.js docs.

### Context7 (Library Docs)

Use for external library docs: `resolve-library-id` → `query-docs`. Essential for current Next.js/Prisma/Tailwind patterns.

## HCE Hub coordination (optional)

Some checkouts are coordinated through the HCE Hub over the `hce-hub` MCP
server. **This file deliberately carries no Hub project identity**: every fork
inherits it, and a block naming Sunrise's own project would point a fork's
agents at the wrong project and the platform maintainers' process.

- **No `hce-hub` tools in your tool list** — skip this section. Nothing else
  here depends on it; the workflow without the Hub is
  [`.context/workflow.md`](./.context/workflow.md).
- **`hce-hub` tools present** — the checkout's bootstrap (project identity,
  process tiers, gates) lives in `CLAUDE.local.md`, which is gitignored and
  loaded alongside this file. If it is missing, generate it with the Hub's
  `get_project_bootstrap` tool and save the block there before planning
  anything.

A Hub-coordinated fork may instead commit its own bootstrap to its copy of this
file. Sunrise no longer ships the `hce-hub:bootstrap` markers, so once a fork
has resolved the one sync that removed Sunrise's block (keep your own block
when it conflicts), later syncs leave it alone. See
[`CUSTOMIZATION.md`](./CUSTOMIZATION.md#1-first-steps).

## Gates before a PR

In this order. Read **exit codes**, not piped output — a pipeline that swallows
a failure reports success.

1. `/pre-pr` — this repo's own checklist (`npm run validate` plus a scoped
   test run and the anti-pattern scans).
2. `/security-review`
3. `/code-review`
4. `npm run format`

Fix review findings as new commits; never amend a reviewed commit.

## Essential Commands

```bash
# Development
npm run dev                    # Start dev server
npm run validate               # CHANGELOG + Node version + type-check + lint + format (Prettier + Prisma)

# Database
npm run db:migrate:dev         # Create and apply migration (dev only)
npm run db:migrate:deploy      # Apply pending migrations (prod / CI)
npm run db:migrate:status      # Show migration status
npm run db:seed                # Apply new/changed seed units
npm run db:reset               # Drop, re-migrate, re-seed from scratch
npm run db:studio              # Open Prisma Studio

# Testing
npm run test:changed           # Tests this branch affects + whole-tree guards (fast; what /pre-pr runs)
npm run test:changed:coverage  # ...and gate coverage per changed file (≥80% each)
npm run test                   # Full suite — for a merge from main, a release cut, or the whole picture
npm run test:watch             # Watch mode
npm run smoke:chat             # Smoke: streaming chat handler vs real dev DB

# Docker
docker-compose up              # Start dev environment
docker-compose down            # Stop services
```

Full command reference: `.context/commands.md`

## Project-Specific Patterns

### Route Groups

```
app/
├── (auth)/        # Auth pages (login, signup) — minimal layout
├── (protected)/   # Authenticated routes — requires session
├── (public)/      # Public routes — marketing, landing
├── admin/         # Admin dashboard — creates /admin/* URLs (not a route group)
└── api/v1/        # Versioned API endpoints
```

**Route groups** `(name)` organize code without affecting URLs. **Regular folders** like `admin/` create URL segments.

**Adding pages:** Same layout → add to existing group. Different layout → create new group or folder.

### Imports

Always use the `@/` path alias — never relative paths. Enforced by ESLint (`no-restricted-imports`).

```typescript
import { logger } from '@/lib/logging'; // ✅
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/forms/form-error'; // ✅ even for sibling files
import { logger } from '../../lib/logging'; // ❌
import { FormError } from './form-error'; // ❌ no exception for siblings
```

**Why no sibling-import exception:** Sunrise is a starter template. Downstream forks copy folders, rename modules, and split capsules — `@/` survives those moves; `./` breaks silently. A single mechanical rule is also grep-checkable by `/pre-pr` and `/code-review`, removes "is this local or cross-module?" judgment, and avoids the slow drift toward inconsistency that exception-laden rules invite. We accept the cost: cohesive capsules (`components/forms/`, `components/admin/orchestration/workflow-builder/`) read slightly more verbosely than they would with `./` siblings. That trade is intentional, not an oversight.

### API Response Format

```typescript
// Success
{ success: true, data: { ... }, meta?: { ... } }

// Error
{ success: false, error: { code: "ERROR_CODE", message: "...", details?: { ... } } }
```

### Key Utilities

| Need                  | Utility                                                              | Location                                |
| --------------------- | -------------------------------------------------------------------- | --------------------------------------- |
| API responses         | `successResponse()`, `errorResponse()`                               | `lib/api/responses.ts`                  |
| Auth guards           | `withAuth()`, `withAdminAuth()`                                      | `lib/auth/guards.ts`                    |
| Rate-limit policy     | `RATE_LIMIT_POLICY`, `findRateLimitRule()`                           | `lib/security/rate-limit-policy.ts`     |
| Rate-limit dispatcher | `applyRateLimit()` (called from `proxy.ts`)                          | `lib/security/rate-limit-middleware.ts` |
| Rate-limit primitives | `authLimiter`, `apiLimiter`, `chatLimiter`, etc. (per-flow sub-caps) | `lib/security/rate-limit.ts`            |
| Client IP             | `getClientIP()`                                                      | `lib/security/ip.ts`                    |
| Sanitization          | `escapeHtml()`, `sanitizeUrl()`                                      | `lib/security/sanitize.ts`              |
| User erasure (GDPR)   | `requestUserErasure()` → `eraseUser()`                               | `lib/privacy/erasure-requests.ts`       |
| Subject access (GDPR) | `exportUserData()`                                                   | `lib/privacy/export-user.ts`            |
| Server fetch          | `serverFetch()`                                                      | `lib/api/server-fetch.ts`               |
| Logging               | `logger.info()`, `logger.error()`                                    | `lib/logging/index.ts`                  |
| Local storage         | `useLocalStorage()`                                                  | `lib/hooks/use-local-storage.ts`        |
| Wizard state          | `useWizard()`                                                        | `lib/hooks/use-wizard.ts`               |
| Unmount-safe timer    | `useTimeout()`                                                       | `lib/hooks/use-timeout.ts`              |
| ETag / 304            | `computeETag()`, `checkConditional()`                                | `lib/api/etag.ts`                       |

## Skills

Use these for implementation tasks:

| Skill                               | Use For                                                |
| ----------------------------------- | ------------------------------------------------------ |
| `/api-builder`                      | REST API endpoints                                     |
| `/form-builder`                     | Forms with Zod + react-hook-form                       |
| `/component-builder`                | Reusable React components                              |
| `/page-builder`                     | New pages with layouts/metadata                        |
| `/testing`                          | Quick test patterns reference                          |
| `/test-plan`                        | Analyze code and produce a test plan                   |
| `/test-write`                       | Execute test plan with test-engineer agents            |
| `/test-review`                      | Confidence-scored test quality report (≥80 filter)     |
| `/test-fix`                         | Apply findings from a `/test-review` report            |
| `/test-coverage`                    | Find coverage gaps and untested files                  |
| `/test-triage`                      | Ledger-driven triage for codebase-wide remediation     |
| `/email-designer`                   | React Email templates                                  |
| `/docs-writer`                      | Create/update .context/ docs                           |
| `/docs-audit`                       | Check documentation accuracy                           |
| `/orchestration-agent-architect`    | Agentic design patterns, orchestration architecture    |
| `/orchestration-capability-builder` | Custom agent capabilities (Zod, registry, DB, binding) |
| `/orchestration-workflow-builder`   | Workflow DAGs with 15 step types                       |
| `/orchestration-knowledge-builder`  | Knowledge base setup (upload, embed, scope)            |
| `/orchestration-solution-builder`   | End-to-end orchestration solutions                     |

## Test Engineering

Testing has a dedicated command workflow. The commands break down into three jobs — pick the one that matches the situation, don't loop them together reflexively.

### Three Jobs

| Job         | When                                         | Commands                                                                                     |
| ----------- | -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Floor**   | Ongoing — raise quality on legacy test files | `/test-triage scan` → `worklist` → `rescan` · optionally `/test-fix from-rescan`             |
| **Ceiling** | One-shot — build out a critical module       | `/test-coverage` → `/test-plan coverage` → `/test-write plan` → `/test-review` → `/test-fix` |
| **Gate**    | Every PR — catch regressions before merge    | `/test-review` (branch diff) or `/test-review pr [number]` (PR comment)                      |

### Testing Commands

| Command          | Purpose                                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `/test-plan`     | Analyze code and produce a phased, prioritized test plan                                                                               |
| `/test-write`    | Execute a plan by spawning test-engineer subagents                                                                                     |
| `/test-review`   | Confidence-scored quality report (filter ≥80). Writes `.reviews/tests-{slug}.md`. `pr` mode posts a GitHub PR comment.                 |
| `/test-fix`      | Apply findings from a `.reviews/tests-{slug}.md` report (`--all` or `--findings=N,N,N`). Second mode: `from-rescan <file>` for ledger. |
| `/test-coverage` | Find coverage gaps and untested files                                                                                                  |
| `/test-triage`   | Grade test files (Clean/Minor/Bad/Rotten) for codebase remediation                                                                     |

### Common Flows

**PR gate** (most common — every branch before merge):

```
/test-review pr            → review + post PR comment (silent if no findings ≥80)
/test-fix --all            → applies every finding ≥80 from the latest report
# OR: /test-fix --findings=1,3,5   → pick specific findings
# OR: /test-review                 → local-only branch diff → .reviews/tests-branch-{name}.md
```

`/test-review` is diagnostic, not a gate — it produces a confidence-scored report; the human (or PR reviewer) judges what to action. `/test-fix` does not re-audit after applying.

**Ceiling pass** (one-shot on a critical module):

```
/test-coverage lib/auth        → finds coverage gaps
/test-plan coverage lib/auth   → produces phased plan
/test-write plan               → executes (spawns test-engineer agents)
/test-review lib/auth          → audits quality
/test-fix --all                → applies findings
```

**Add tests for branch changes** (no existing tests yet):

```
/test-plan           → produces phased plan from branch diff
/test-write plan     → executes Sprint 1
/test-review         → audits what was written (writes .reviews/tests-branch-{name}.md)
/test-fix --all      → fixes findings
```

The chain stops at `/test-fix`. Re-run `/test-review` only if the source changed after fixes, or on the next PR — do not loop reflexively.

**Codebase-wide test remediation (Floor)** — legacy green-bar cleanup:

```
/test-triage scan <folder>       → grade files, write to ledger
/test-triage worklist            → see prioritised queue (Rotten first)
/test-triage fix <file>          → print both fix paths (A: rescan-driven fast path · B: full review)
/test-fix from-rescan <file>     → path A: apply ledger NOTES directly (Minor/Bad with specific findings)
/test-review <file> → /test-fix  → path B: full audit then apply (Rotten, or vague findings)
/test-triage rescan <file>       → re-grade after fix, update ledger
```

Use `/test-triage` for quality remediation across 360+ files — it grades cheaply via regex + narrow Sonnet pass and tracks progress across sessions. Use `/test-review` for branch-scoped audit (1–20 file pairs).

**Quick test for 1-2 files** (skips planning):

```
/test-write lib/auth/guards.ts    → inline plan + execute
```

### How It Works

`/test-review` writes a **confidence-scored report** to `.reviews/tests-{slug}.md`: 5 parallel Sonnet agents (assertion quality, coverage, mock realism, brittleness, alignment) score findings 0–100, and the report shows findings ≥80. There is no auto-loop — the user (or PR reviewer) reads the report and picks what to action. `/test-fix` consumes a report by slug or by most-recent mtime.

`/test-coverage` and `/test-plan` chain via structured output: `/test-plan` consumes coverage findings to build sprint-based plans; `/test-write` executes plans by spawning **test-engineer** subagents (defined in `.claude/agents/test-engineer.md`).

All commands default to branch diff mode but accept file/folder paths. The test-engineer agent reads `.context/testing/` for patterns and validates tests pass lint and type-check before completing.

### Agent vs Skill vs Commands

| Use                     | When                                                                |
| ----------------------- | ------------------------------------------------------------------- |
| **`/test-*` commands**  | Standard workflow — planning, writing, reviewing, coverage analysis |
| **test-engineer agent** | Spawned automatically by `/test-write` — don't invoke directly      |
| **`/testing` skill**    | Quick patterns reference, single test file guidance                 |

## Documentation

**Entry point:** `.context/substrate.md` — full navigation and AI usage patterns

> **Two namespace tiers are reserved for downstream forks — Sunrise core must
> never create files or tables under either.** `/app` is the **leaf-fork** tier
> (`.context/app/`, `lib/app/**` fork-owned scaffold, `components/app/**`, and
> `prisma/schema/app.prisma` — which ships empty; the platform's own app-domain
> models live in `prisma/schema/platform.prisma`). `/framework` is the
> **framework-layer** tier for forks that sit _between_ Sunrise and their own
> leaf forks (e.g. Daybreak): `lib/framework/`, `components/framework/`,
> `.context/framework/`, `prisma/schema/framework-*.prisma`, and the
> `framework_` table prefix. Keeping
> both empty upstream is what lets a fork's files there merge cleanly. Sunrise
> platform docs go under a named domain folder (below); the app boot seam is
> `lib/app/bootstrap.ts` (empty `initApp()`). See
> [`CUSTOMIZATION.md`](./CUSTOMIZATION.md#the-appplatform-model).

| Domain                   | Path                                                      | Key Content                                                                                                                                      |
| ------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Architecture             | `.context/architecture/`                                  | System design, deployment                                                                                                                        |
| CI Pipeline              | `.context/architecture/ci.md`                             | GitHub Actions pipeline; public/private-fork adaptation, `CI_TEST_SCOPE` knob, GHAS-skip, sharding, the two forker gotchas                       |
| Checks & Gates           | `.context/architecture/checks.md`                         | "I found nothing" vs "I could not look" — the six channels, with the defect each one caused                                                      |
| Fork Init Seams          | `.context/architecture/fork-init-seams.md`                | The eleven `lib/app/*` seams; the rollback guarantee, the roster (derived, not written), and what per-registration isolation still needs         |
| Multi-Tenancy            | `.context/architecture/multi-tenancy.md`                  | Enabling the opt-in capability: `TENANCY_MODE=multi`, the role split, `db:tenancy:enable`; what a fork adds for its models; what the tests catch |
| Multi-Tenancy Design     | `.context/architecture/multi-tenancy-design.md`           | Binding design for the opt-in tenancy capability: the 2026-08-27 decisions, design principles, target architecture, assurance, spikes            |
| Multi-Tenancy Research   | `.context/architecture/multi-tenancy-research.md`         | Gap analysis: five isolation planes, control/commercial planes, ownership matrix, fork merge surface, provisions for forks                       |
| Authentication           | `.context/auth/`                                          | better-auth, sessions, guards                                                                                                                    |
| Authorization            | `.context/auth/authorization.md`                          | The policy seam and its four chokepoints; tier/ownership/org inputs; the owner-scoped list recipe; what is **not** behind the seam yet           |
| API                      | `.context/api/`                                           | Endpoints, responses, client                                                                                                                     |
| Database                 | `.context/database/`                                      | Prisma schema, migrations, seeding                                                                                                               |
| Security                 | `.context/security/`                                      | Rate limiting, headers, CORS                                                                                                                     |
| Privacy                  | `.context/privacy/`                                       | Consent, erasure (Art. 17), subject access (Art. 15) and its source manifest; org export / erasure and the org manifest (§106)                   |
| Tenancy: Org Identity    | `.context/tenancy/identity.md`                            | `Org` / `OrgMembership`, the install-org invariant and its role rule, the lifecycle API and its rules, credential `orgId`, what a fork may add   |
| Tenancy: Support Access  | `.context/tenancy/support-access.md`                      | An org's consent for vendor support to enter it: `OrgSupportGrant`, who may grant and revoke, levels, bounds, privacy                            |
| Tenancy: Context         | `.context/tenancy/context.md`                             | `getTenantContext` / `runAsOrg` / `runAsSystem` / `forEachOrg`, the guards' read rule, the `x-sunrise-org` resolver seam, the data layer         |
| Tenancy: Row Isolation   | `.context/tenancy/isolation.md`                           | The `org_isolation` policy, `db:tenancy:enable\|disable`, the required role split + `MIGRATE_DATABASE_URL`, the derived T-series drift probes    |
| Logging                  | `.context/logging/`                                       | Structured logging, request ctx                                                                                                                  |
| Testing                  | `.context/testing/`                                       | Patterns, mocking, async                                                                                                                         |
| Email                    | `.context/email/`                                         | Templates, sending                                                                                                                               |
| Workflow                 | `.context/workflow.md`                                    | Git, commits, PR process                                                                                                                         |
| AI Orchestration         | `.claude/docs/agent-orchestration.md`                     | Architectural rules for Claude Code sessions (platform-agnostic core, file paths)                                                                |
| Orchestration Spec       | `.context/orchestration/meta/functional-specification.md` | **Canonical** — what the system does (every step type, capability, route, schema model)                                                          |
| Orchestration Decisions  | `.context/orchestration/meta/architectural-decisions.md`  | Why each choice was made; alternatives rejected and the reasons                                                                                  |
| Orchestration Roadmap    | `.context/orchestration/meta/improvement-priorities.md`   | Prioritised improvements against actual deployment profile                                                                                       |
| Orchestration Hosting    | `.context/orchestration/meta/hosting-requirements.md`     | What it takes to run in production; platform comparison                                                                                          |
| Orchestration Meta Index | `.context/orchestration/meta/README.md`                   | Index for the 8 meta docs (spec, decisions, roadmap, commercial, QA)                                                                             |
| Orchestration Overview   | `.context/admin/orchestration.md`                         | Admin operator landing — quick start and pointers to admin sub-pages                                                                             |
| Solution Builder         | `.context/admin/orchestration-solution-builder.md`        | Problem-to-solution guide, 5 worked examples                                                                                                     |
| Capabilities Guide       | `.context/admin/orchestration-capabilities-guide.md`      | How to create capabilities, BaseCapability ref                                                                                                   |
| Workflows Guide          | `.context/admin/orchestration-workflows-guide.md`         | Step types, error strategies, templates, extending                                                                                               |
| LLM Providers            | `.context/orchestration/llm-providers.md`                 | Provider abstraction, cost tracking                                                                                                              |
| Capabilities             | `.context/orchestration/capabilities.md`                  | Tool dispatcher, built-ins, rate limits                                                                                                          |
| Streaming Chat           | `.context/orchestration/chat.md`                          | Chat handler, tool loop, context builder                                                                                                         |
| Knowledge Base           | `.context/orchestration/knowledge.md`                     | Document ingestion, chunking, vector search                                                                                                      |
| Workflows                | `.context/orchestration/workflows.md`                     | DAG validator, step types, error codes                                                                                                           |
| Workflow Versioning      | `.context/orchestration/workflow-versioning.md`           | Publish/draft/rollback model, execution pinning, audit events                                                                                    |
| Cost Estimation          | `.context/orchestration/cost-estimation.md`               | Generic pre-run USD estimate service; empirical/heuristic modes; trigger-UI recipe                                                               |
| Step Provenance          | `.context/orchestration/provenance.md`                    | `output.sources` contract, engine capture, approval/trace UI pills, opt-in guard rule                                                            |
| Agent Field Registry     | `.context/orchestration/agent-fields.md`                  | Single source of truth for `AiAgent` config fields; how to add a field, derived vs parity-tested surfaces, fork seam                             |
| Platform Agents          | `.context/orchestration/platform-agents.md`               | Sunrise's own agents as code definitions, one instance per org; who owns which field; the reconcile, its five callers and its fork seam          |
| Patterns & Steps         | `.context/orchestration/patterns-and-steps.md`            | The 21 canonical patterns, step→pattern relationships, author guidance                                                                           |
| Orchestration Engine     | `.context/orchestration/engine.md`                        | Runtime executor, registry, events, strategies                                                                                                   |
| Tracing (OTEL plug-in)   | `.context/orchestration/tracing.md`                       | Tracer interface, no-op default, OTEL adapter, span tree, attributes                                                                             |
| External Calls           | `.context/orchestration/external-calls.md`                | HTTP executor, outbound rate limits, auth, response caps                                                                                         |
| Resilience & Errors      | `.context/orchestration/resilience.md`                    | Circuit breaker, fallback, budget UX, input guard                                                                                                |
| Output Guard             | `.context/orchestration/output-guard.md`                  | Topic boundaries, PII detection, brand voice                                                                                                     |
| Agent Visibility         | `.context/orchestration/agent-visibility.md`              | Visibility modes, invite tokens, access control                                                                                                  |
| API Keys                 | `.context/orchestration/api-keys.md`                      | Self-service API keys, scopes, key resolution                                                                                                    |
| MCP Server               | `.context/orchestration/mcp.md`                           | MCP protocol, tools, resources, keys, audit                                                                                                      |
| Orchestration Admin API  | `.context/orchestration/admin-api.md`                     | Agents, capabilities, chat, knowledge, executions                                                                                                |
| Orchestration Endpoints  | `.context/api/orchestration-endpoints.md`                 | Admin HTTP reference — full table of every admin route                                                                                           |
| Provider Selection       | `.context/orchestration/provider-selection-matrix.md`     | Tier classification, decision heuristic, model audit workflow                                                                                    |
| Consumer Chat API        | `.context/api/consumer-chat.md`                           | End-user chat endpoints, agent visibility, rate limits                                                                                           |
| Document Ingestion       | `.context/orchestration/document-ingestion.md`            | Multi-format parsing, PDF preview flow, parser arch                                                                                              |
| Scheduling & Webhooks    | `.context/orchestration/scheduling.md`                    | Cron schedules, webhook triggers, scheduler tick                                                                                                 |
| Data Retention & Pruning | `.context/orchestration/retention.md`                     | Scheduled purge of aged conversations/executions/evals/logs; terminal-only, coherent windows                                                     |
| Inbound Triggers         | `.context/orchestration/inbound-triggers.md`              | Slack / Postmark / generic-HMAC adapters, replay protection, per-channel payload tables                                                          |
| Event Hooks              | `.context/orchestration/hooks.md`                         | In-process dispatch, outbound webhooks vs internal handlers                                                                                      |
| Client Analytics         | `.context/orchestration/analytics.md`                     | Popular topics, unanswered questions, engagement, gaps                                                                                           |
| Autonomous Orchestration | `.context/orchestration/autonomous-orchestration.md`      | Orchestrator step, workflows vs autonomous, when to use each                                                                                     |
| Backup & Restore         | `.context/orchestration/backup.md`                        | Export/import config, schema versioning, ImportResult                                                                                            |
| Experiments (A/B)        | `.context/orchestration/experiments.md`                   | Variants, lifecycle (draft→running→completed), run API                                                                                           |
| Embed Widget             | `.context/orchestration/embed.md`                         | Token auth, CORS, widget.js loader, Shadow DOM chat                                                                                              |
| SSE Bridge               | `.context/api/sse.md`                                     | `sseResponse` helper, framing, sanitization                                                                                                      |
| Orchestration Dashboard  | `.context/admin/orchestration-dashboard.md`               | Admin landing page, data sources, layout                                                                                                         |
| Agents List / Pages      | `.context/admin/orchestration-agents.md`                  | List, create, edit shells; table, bulk export                                                                                                    |
| Agent Form               | `.context/admin/agent-form.md`                            | 6-tab create/edit form, FieldHelp reference                                                                                                      |
| Agent Profiles (admin)   | `.context/admin/orchestration-agent-profiles.md`          | Shared persona / voice / guardrails library, attached-agent counts                                                                               |
| Agent Profiles (runtime) | `.context/orchestration/agent-profiles.md`                | Inheritance resolver, override/append modes, composition order                                                                                   |
| Capabilities List        | `.context/admin/orchestration-capabilities.md`            | Table, category filter, agents-using count                                                                                                       |
| Capability Form          | `.context/admin/capability-form.md`                       | 4 tabs, visual builder ↔ JSON editor, safety                                                                                                     |
| Providers List           | `.context/admin/orchestration-providers.md`               | Card grid, status dots, env-var-only security                                                                                                    |
| Provider Form            | `.context/admin/provider-form.md`                         | 4-flavor selector, reverse-mapping on edit                                                                                                       |
| Provider Models (admin)  | `.context/admin/orchestration-provider-models.md`         | Matrix view, decision heuristic, model form                                                                                                      |
| Provider Audit Guide     | `.context/admin/orchestration-provider-audit-guide.md`    | Walkthrough: run the built-in audit workflow, tamper test                                                                                        |
| Costs & Budget           | `.context/admin/orchestration-costs.md`                   | Summary, trend, savings, settings singleton                                                                                                      |
| Workflow Builder         | `.context/admin/workflow-builder.md`                      | React Flow canvas, palette, step registry                                                                                                        |
| Learning UI              | `.context/admin/orchestration-learn.md`                   | Pattern explorer, advisor chatbot, quiz, tabbed hub                                                                                              |
| Knowledge Base UI        | `.context/admin/orchestration-knowledge-ui.md`            | Document management, upload, search test                                                                                                         |
| Chat Interface           | `.context/admin/orchestration-chat-interface.md`          | Reusable SSE chat component, embedded mode                                                                                                       |
| Conversations (admin)    | `.context/admin/orchestration-conversations.md`           | Conversation list, trace viewer, tagging, export                                                                                                 |
| Evaluations UI           | `.context/admin/orchestration-evaluations.md`             | Evaluation runner, annotations, completion flow                                                                                                  |
| Evaluation Metrics       | `.context/orchestration/evaluation-metrics.md`            | Named-metric scoring (faithfulness, groundedness, relevance), rescore                                                                            |
| Dataset-driven Evals     | `.context/orchestration/evaluations.md`                   | Phase 1 batch runs: datasets, grader registry, worker, polymorphic subject                                                                       |
| Observability Dashboard  | `.context/admin/orchestration-observability.md`           | Dashboard metrics, trace viewers, logging audit                                                                                                  |
| Live Engine (admin)      | `.context/admin/orchestration-executions-live-engine.md`  | Stuck-execution dashboard (embedded above the executions list), force-fail action, lease inspector, stuck-threshold setting                      |
| Analytics (admin)        | `.context/admin/orchestration-analytics.md`               | Usage, popular topics, unanswered, feedback, gaps                                                                                                |
| Audit Log (admin)        | `.context/admin/orchestration-audit-log.md`               | Immutable config change log, entity filters                                                                                                      |
| Approval Queue (admin)   | `.context/admin/orchestration-approvals.md`               | Pending approvals list, approve/reject, sidebar badge                                                                                            |
| Setup Wizard             | `.context/admin/setup-wizard.md`                          | 5-step guided setup flow, resume behavior                                                                                                        |
| Waitlist                 | `.context/waitlist/overview.md`                           | Pre-launch waitlist: the config seam (the on switch), join rules, tenancy, privacy (§125)                                                        |
| Contextual Help          | `.context/ui/contextual-help.md`                          | `<FieldHelp>` directive for form fields                                                                                                          |
| Form Save Errors         | `.context/ui/form-errors.md`                              | `<SaveError>` + `useSaveFailure()`: one way every form shows a failed save, beside Save; `check:save-errors` fails a hand-drawn box              |
| UI Hooks                 | `.context/ui/hooks.md`                                    | `useLocalStorage`, `useWizard`, `useTimeout`                                                                                                     |
| Per-Surface Theming      | `.context/ui/surface-theming.md`                          | `data-surface` seam: proxy classification, `<SurfaceSync>`, fork-owned `brand-theme.css`, the six design constraints                             |

## Troubleshooting

**Database connection fails:**

- Check `DATABASE_URL` in `.env.local`
- In Docker: use `db` not `localhost`

**Build fails:**

- Run `npm run type-check` for errors
- Run `npx prisma generate` after schema changes

**Lint dies with ENOENT before reading any source file:**

- Stale paths in the ESLint cache (see the `coverage/**` note in `eslint.config.mjs`)
- Run `npm run clean:cache` — the toolchain caches are `.eslintcache` and
  `.prettiercache` at the repo root, so `rm -rf .next` no longer clears them (#677)

**Auth not working:**

- Verify `BETTER_AUTH_SECRET` is set
- Check `BETTER_AUTH_URL` matches app URL

**Peer dependency warnings (better-auth/Prisma):**

- Expected — `.npmrc` has `legacy-peer-deps=true`
- No action required

## Next.js agent rules

`next dev` (16.4+) keeps a version-matched agent-rules block in `AGENTS.md` and
no longer writes one here. Commit that file when it changes; this import is how
Claude Code reads it.

@AGENTS.md
