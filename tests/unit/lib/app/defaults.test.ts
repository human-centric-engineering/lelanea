/**
 * Tests: lib/app/ seams ship as no-op defaults
 *
 * Every `lib/app/*` file is a fork-owned scaffold that Sunrise ships EMPTY. This
 * file exercises the REAL defaults to lock in that contract — a stray default
 * registration would silently apply to every install (a lint rule every fork
 * inherits, an auth email swapped out, a restricted agent's document access
 * widened).
 *
 * ---------------------------------------------------------------------------
 * FORK NOTE — filling a seam is EXPECTED to fail a row here
 * ---------------------------------------------------------------------------
 * This test asserts a property every fork is expected to violate: the seams
 * exist precisely so you fill them. When you fill one, **pin the new value**
 * rather than deleting the row:
 *
 *     // BEFORE (Sunrise default)
 *     assert: () => expect(appEslintConfig).toEqual([]),
 *     // AFTER  (fork spreads its own tier config)
 *     assert: () => expect(appEslintConfig).toEqual(frameworkEslintConfig),
 *
 * Pinning keeps the protection for the seams you have NOT filled; deleting the
 * row loses it silently. The table below is the whole surface — one row per
 * seam — so a fork's diff here is a line, not a rewrite. See CUSTOMIZATION.md §4.
 *
 * ---------------------------------------------------------------------------
 * DAYBREAK — the bridges this fork fills, pinned rather than deleted
 * ---------------------------------------------------------------------------
 * Daybreak fills these `lib/app/*` bridges, so their rows below assert the FILLED
 * value instead of emptiness (the full roster is in CLAUDE.md's banner):
 *
 * - `lib/app/bootstrap.ts`       → `initFramework()` + framework sync
 * - `lib/app/admin-nav.ts`       → the framework's "Framework" sidebar section
 * - `lib/app/data-export.ts`     → the framework tier's Art. 15 manifest
 * - `lib/app/brand.ts`           → Daybreak's product name and legal entity
 * - `lib/app/platform-agents.ts` → the framework's platform agents (the rubric judge)
 * - `lib/app/org-export.ts`      → the framework tier's org-export manifest
 * - `lib/app/owner-classification.ts` → the framework's user-linked models (§115)
 * - `lib/app/capability-seed-pairs.ts` → the framework boot seed's parity exemption
 * - `lib/app/erasure.ts`         → the framework's erasure hook and stale writer (§122)
 *
 * Each delegates to a reserved-empty leaf seam (`leaf-bootstrap.ts`,
 * `leaf-admin-nav.ts`, `leaf-data-export.ts`, `leaf-brand.ts`,
 * `leaf-platform-agents.ts`, `leaf-org-export.ts`, `leaf-owner-classification.ts`,
 * `leaf-capability-seed-pairs.ts`, `leaf-erasure.ts`) which carries the
 * no-op contract forward for leaf forks — those rows are here too. See the
 * Daybreak banner in CLAUDE.md.
 *
 * ---------------------------------------------------------------------------
 * LELANEA — the leaf seams this fork has filled, pinned rather than deleted
 * ---------------------------------------------------------------------------
 * `leaf-bootstrap.ts` (the seventeen journey modules, the facilitation turn
 * hook and the agent's consumer-chat exclusion), `leaf-erasure.ts` (the
 * waitlist's erasure hook), `leaf-data-export.ts` (the waitlist's Art. 15
 * declaration and collector), `leaf-org-export.ts` (every table, for the org
 * export), `leaf-owner-classification.ts` (every user-linked model),
 * `leaf-capability-seed-pairs.ts` (our seeded capabilities and the seeds the
 * strict mock cannot run), `leaf-admin-nav.ts` (the
 * "Lelanea" sidebar section), `context-contributors.ts` (her voice block) and
 * `csp.ts` (the YouTube player's origin) assert the FILLED value. `knowledge-access-contributors.ts` is filled too but
 * its row still asserts only that its init returns cleanly — the resolver
 * exports no way to read its registry back, and adding one would be an edit to a
 * Sunrise-owned file for a test's convenience; it is pinned by registration in
 * `tests/unit/lib/app/knowledge-access-contributors.test.ts` instead. Pinning is what keeps the
 * protection for every seam still empty, and turns each row into a guard on the
 * thing we filled it with — see `HB2`.
 *
 * Filling `leaf-admin-nav.ts` also moves the `lib/app/admin-nav.ts` BRIDGE row,
 * which asserted that exactly one section — Daybreak's — was registered. That is
 * two edits for one seam rather than one, and it is the shape of the contract
 * working: the bridge row still holds the framework section in place and still
 * fails on a stray third, it just now knows ours is there too.
 *
 * @see lib/app/ · CUSTOMIZATION.md §4
 */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';

/**
 * LELANEA — the leaf's filled seams reach Prisma, so the client is stubbed.
 *
 * `leaf-bootstrap.ts` and `leaf-data-export.ts` both import
 * `lib/app/waitlist/service.ts` (and the latter `lib/app/gateway/acknowledgements.ts`),
 * which import `@/lib/db/client`. Importing that
 * module for real builds a `pg.Pool` from `env.DATABASE_URL`, which is undefined
 * in this harness — so the stub is what keeps these rows exercising the REAL
 * seams rather than forcing them into `UNASSERTED_SEAMS`.
 *
 * It is a stub, not a fixture: the rows below assert what the seams REGISTER,
 * and the one that reaches a query asserts only the shape of the section key.
 * What the collector's query actually selects is asserted against a stubbed
 * client in `tests/unit/lib/app/waitlist/service.test.ts`.
 */
vi.mock('@/lib/db/client', () => ({
  prisma: {
    // The leaf boot reads the discovery questions for Onboarding's slots
    // (t-101); none here, so the module declares none.
    appQuestionSet: { findUnique: vi.fn(async () => null) },
    appWaitlistEntry: {
      findMany: vi.fn(async () => []),
      // The user-created row below dispatches through the real seam; a null
      // here is "no row has that address", the ordinary case, so the pin can
      // assert the hook REACHED the table without pretending a row was linked.
      findUnique: vi.fn(async () => null),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    appAcknowledgement: { findMany: vi.fn(async () => []) },
    appUserBudget: { findMany: vi.fn(async () => []) },
    // §08 t-54 — the turn record, for the export collector's section key.
    appTurn: { findMany: vi.fn(async () => []) },
    appSafetyEvent: { findMany: vi.fn(async () => []), create: vi.fn(async () => ({})) },
    appMemoryEmbedding: { findMany: vi.fn(async () => []) },
    appJourneyEntry: { findMany: vi.fn(async () => []) },
    appDiscoveryDraft: { findMany: vi.fn(async () => []) },
    // f-slots t-70 — the taxonomy the global slot provider reads. Empty is the
    // useful return here: the framework's global pass treats "provider supplied
    // nothing" as a fluke and returns before it opens a transaction, so the
    // `leaf-bootstrap.ts` row can prove the provider is registered and reaches
    // this table without the mock having to stand in for `executeTransaction`.
    appSlotDefinition: { findMany: vi.fn(async () => []) },
  },
}));

import { ownModuleProblems, scaffoldsOnDisk, unlistedSeams } from '@/tests/helpers/app-scaffolds';
import { registerAppRateLimits } from '@/lib/app/rate-limit';
import { registerAppTenantResolver } from '@/lib/app/tenant-resolver';
import { hasTenantResolver } from '@/lib/tenancy/resolver';
import { initAppCapabilities } from '@/lib/app/capabilities';
import {
  hasProviderCredentialResolver,
  resetProviderCredentialResolver,
  resolveProviderCredential,
} from '@/lib/orchestration/llm/provider-credentials';
import { initAppContextContributors } from '@/lib/app/context-contributors';
import {
  FACILITATION_CONTEXT_TYPE,
  VOICE_CONTEXT_TYPE,
  loadFacilitationVoiceContext,
  loadVoiceContext,
} from '@/lib/app/voice/context-contributor';
import { FACILITATION_SURFACE_CONTEXT_TYPE } from '@/lib/framework/facilitation/agents/surface';
import {
  __resetFacilitationTurnHookForTests,
  getFacilitationTurnHook,
  passThroughFacilitationTurn,
} from '@/lib/framework/facilitation/agents/turn-hook';
import { runRecordedTurn } from '@/lib/app/agent/turns';
import {
  isExcludedFromConsumerChat,
  resetConsumerChatExclusions,
} from '@/lib/orchestration/chat/consumer-exclusions';
import { VOICE_AGENT_SLUG } from '@/lib/app/voice/fingerprint';
import {
  __resetGlobalSlotDefinitionProviderForTests,
  syncGlobalSlotDefinitions,
} from '@/lib/framework/data-slots/sync';
import { initAppNav } from '@/lib/app/admin-nav';
import { initLeafAdminNav } from '@/lib/app/leaf-admin-nav';
import { initLeafPlatformAgents } from '@/lib/app/leaf-platform-agents';
import { initLeafApp } from '@/lib/app/leaf-bootstrap';
import { getModuleDefinitions, LELANEA_MODULE_COUNT } from '@/lib/app/modules/definitions';
import {
  getRegisteredModules,
  __resetModuleRegistryForTests,
} from '@/lib/framework/modules/registry';
import { WAITLIST_ERASURE_HOOK, eraseWaitlistEntriesForUser } from '@/lib/app/waitlist/service';
import { publicNavItems, footerNavItems, footerLegalItems } from '@/lib/app/public-nav';
import { protectedNavItems } from '@/lib/app/protected-nav';
import { appAuthLandingRoute, appAuthLandingLabel } from '@/lib/app/auth-landing';
import InvitationEmail from '@/components/app/emails/invitation';
import WelcomeEmail from '@/components/app/emails/welcome';
import { initApp } from '@/lib/app/bootstrap';
import { initAppKnowledgeAccessContributors } from '@/lib/app/knowledge-access-contributors';
import { initAppGuardFloorContributors } from '@/lib/app/guard-floor-contributors';
import { initAppGuardEventContributors } from '@/lib/app/guard-event-contributors';
import { appAgentFields } from '@/lib/app/agent-fields';
import { appProtectedRoutes } from '@/lib/app/protected-routes';
import { appCredentialPaths } from '@/lib/app/credential-paths';
import { appEnvSchema } from '@/lib/app/env';
import { footerCopyright } from '@/lib/app/footer';
import { APP_API_KEY_SCOPES } from '@/lib/app/api-key-scopes';
import { listValidApiKeyScopes, CORE_API_KEY_SCOPES } from '@/lib/auth/api-key-scopes';
import appEslintConfig from '@/lib/app/eslint.config.mjs';
import { appConnectSrc, appFrameSrc, appMediaSrc, appScriptSrc } from '@/lib/app/csp';
import { resolveAppFrameAncestors } from '@/lib/app/frame-ancestors';
import appFrameablePaths from '@/lib/app/frameable-paths.json';
import {
  appCoverageExclusions,
  appAlwaysRunTests,
  appOwnerlessSurfaceExceptions,
} from '@/lib/app/ci';
import {
  leafCoverageExclusions,
  leafAlwaysRunTests,
  leafOwnerlessSurfaceExceptions,
} from '@/lib/app/leaf-ci';
import { occupiedTiers } from '@/lib/app/reserved-tiers';
import { appOwnModules } from '@/lib/app/own-modules';
import { APP_CAPABILITY_PAIRS, APP_UNCHECKED_SEEDS } from '@/lib/app/capability-seed-pairs';
import { LEAF_CAPABILITY_PAIRS, LEAF_UNCHECKED_SEEDS } from '@/lib/app/leaf-capability-seed-pairs';
import {
  initLeafOwnerClassification,
  LEAF_OWNER_CLASSIFICATION,
} from '@/lib/app/leaf-owner-classification';
import { initAppUserCreatedHooks } from '@/lib/app/user-created';
import {
  dispatchUserCreated,
  __resetUserCreatedHooksForTests,
} from '@/lib/auth/user-created-hooks';
import { prisma } from '@/lib/db/client';
import { collectLeafSubjectData, initLeafSubjectSources } from '@/lib/app/leaf-data-export';
import { initLeafOrgSources } from '@/lib/app/leaf-org-export';
import { initLeafErasureHooks } from '@/lib/app/leaf-erasure';
import {
  getAppSubjectSources,
  getAppExcludedSubjectSources,
  __resetAppSubjectSourceRegistryForTests,
} from '@/lib/privacy/subject-source-registry';
import {
  getAppOrgSources,
  getAppExcludedOrgSources,
  appOrgDeclarationsFailed,
  __resetAppOrgSourceRegistryForTests,
} from '@/lib/privacy/org-source-registry';
import { getAppJobs, __resetAppJobsForTests } from '@/lib/orchestration/maintenance/app-jobs';
import {
  getAppStaleWriters,
  getErasureCleanupHooks,
  __resetErasureCleanupHooksForTests,
} from '@/lib/privacy/erasure-hooks';
import { getEffectiveRateLimitPolicy, RATE_LIMIT_POLICY } from '@/lib/security/rate-limit-policy';
import {
  hasProviderEligibilityResolver,
  resolveEligibleProviders,
} from '@/lib/orchestration/llm/provider-eligibility';
import { getRegisteredNavSections, __resetNavRegistryForTests } from '@/lib/admin-nav/registry';
import {
  listAppMcpResourceTypes,
  listAllowedMcpResourceUriSchemes,
  __resetAppMcpResourcesForTests,
} from '@/lib/orchestration/mcp/resource-registry';
import {
  listGraders,
  __resetGraderRegistryForTests,
} from '@/lib/orchestration/evaluations/graders/registry';
import {
  registeredEvalCaseHookAgents,
  __resetEvalCaseHooksForTests,
} from '@/lib/orchestration/evaluations/case-hooks';
import {
  CORE_PLATFORM_AGENTS,
  getPlatformAgent,
  listPlatformAgents,
  __resetPlatformAgentsForTests,
} from '@/lib/orchestration/agents/platform-agents';
import {
  ACCOUNT_SURFACES,
  getRegisteredAccountSections,
  __resetAccountSectionRegistryForTests,
} from '@/lib/account-sections/registry';
import { initAppAuthorizationPolicy } from '@/lib/app/authorization';
import { ORG_TIER_ADMIN_PAGES, adminPageTier } from '@/lib/auth/admin-tier';
import { APP_ORG_TIER_ADMIN_ROUTES } from '@/lib/app/admin-tier-routes';
import { appOrgAdminLandingRoute } from '@/lib/app/admin-landing';
import { orgAdminLanding } from '@/lib/auth/admin-landing';
import {
  getAppOrgTierAdminPages,
  namedAdminTiers,
  orgTierAdminPages,
  __resetAppOrgTierAdminPagesForTests,
  closedCoreOrgTierSections,
} from '@/lib/auth/org-tier-admin-pages';
import {
  appOwnerClassifications,
  __resetAppOwnerClassificationForTests,
} from '@/lib/db/owner-classification';
import {
  appTenancyClassifications,
  __resetAppTenancyClassificationForTests,
} from '@/lib/tenancy/classification';
import {
  DEFAULT_AUTHORIZATION_POLICY,
  getAuthorizationPolicy,
  hasAppAuthorizationPolicy,
  __resetAuthorizationPolicyForTests,
} from '@/lib/auth/authorization';

// tests/setup.ts pins these three seams for every file (#1125, #1139). This
// file asserts what Sunrise really ships, so it puts the real scaffolds back:
// their rows below read them through the registries' own lazy wiring, which a
// per-row `importActual` would bypass.
vi.mock('@/lib/app/admin-tier', (importOriginal) => importOriginal());
vi.mock('@/lib/app/user-created', (importOriginal) => importOriginal());
vi.mock('@/lib/app/erasure', (importOriginal) => importOriginal());

/**
 * One row per `lib/app/*` seam.
 *
 * - `seam` — the file a fork edits, and the test name.
 * - `risk` — what a stray default here would do to every install. This is the
 *   reason the row exists; keep it accurate if you pin a fork value.
 * - `assert` — runs the REAL default and asserts it registers/overrides nothing.
 *   May be async.
 */
interface SeamDefault {
  seam: string;
  risk: string;
  assert: () => void | Promise<void>;
}

/**
 * Seam files deliberately absent from the table below, with the reason. The
 * drift guard at the bottom of this file allows exactly these two.
 */
/** This file's own repo-relative path: it reads every pinned seam's real scaffold. */
const THIS_FILE = path.join('tests', 'unit', 'lib', 'app', 'defaults.test.ts');
/** Where the suite-wide seam pins are defined. */
const SETUP_FILE = path.join('tests', 'setup.ts');

const UNASSERTED_SEAMS = new Set([
  // Asserted behaviourally instead — see tests/unit/lib/db/drift-probes.test.ts.
  'lib/app/db-drift.ts',
  // The one seam that ships real logic (a classifier) rather than an empty
  // value, so "registers nothing" is not the contract. Covered by its own tests.
  'lib/app/surface.ts',
  // Daybreak's reserved leaf drift seam — asserted behaviourally alongside the
  // bridge that calls it, in tests/unit/lib/db/drift-probes.test.ts.
  'lib/app/leaf-db-drift.ts',
  // A bridge Daybreak FILLS, and the only one whose body issues real database
  // queries — running it here would need a full Prisma stub for the whole file.
  // Asserted behaviourally instead, against a stubbed client, in
  // tests/unit/lib/framework/privacy/export.test.ts. Its leaf seam
  // (`leaf-data-export.ts`) is pinned to this fork's own declaration in a row
  // below.
  'lib/app/data-export.ts',
]);

/**
 * Every `model X {` declared in the schema files matching `predicate`.
 *
 * Two rows below diff the subject-source registry against the schema on disk —
 * the framework bridge against `framework-*.prisma`, this leaf against
 * `app.prisma`. Reading the schema, rather than a manifest constant, is what
 * makes each assertion say "every table is accounted for" instead of "the
 * manifest agrees with itself".
 */
function modelsInSchemaFiles(predicate: (file: string) => boolean): string[] {
  const schemaDir = path.join(process.cwd(), 'prisma', 'schema');
  return readdirSync(schemaDir)
    .filter((file) => file.endsWith('.prisma') && predicate(file))
    .flatMap((file) => [
      ...readFileSync(path.join(schemaDir, file), 'utf8').matchAll(/^model\s+(\w+)\s*\{/gm),
    ])
    .map((match) => match[1])
    .sort();
}

const SEAM_DEFAULTS: SeamDefault[] = [
  {
    seam: 'lib/app/authorization.ts',
    risk: 'a stray policy would replace the authorization decision at every guarded request and every admin page — the one seam whose default registration would change who can reach what, on every install',
    assert: () => {
      initAppAuthorizationPolicy();
      expect(hasAppAuthorizationPolicy()).toBe(false);
      // BY IDENTITY: what runs must be Sunrise's own object, not something
      // equivalent-looking. `getAuthorizationPolicy()` also runs the fork gate,
      // so this covers the wiring as well as the value.
      expect(getAuthorizationPolicy()).toBe(DEFAULT_AUTHORIZATION_POLICY);
    },
  },
  {
    seam: 'lib/app/llm-providers.ts',
    risk: 'a stray eligibility rule would silently drop provider fallbacks on every install',
    assert: async () => {
      // `importActual`, NOT a plain import: tests/setup.ts pins this seam for
      // every other file, and asserting the pin would prove nothing about what
      // Sunrise actually ships. This is the file that must see the real one.
      const seam =
        await vi.importActual<typeof import('@/lib/app/llm-providers')>('@/lib/app/llm-providers');
      await seam.registerAppProviderEligibility();
      expect(hasProviderEligibilityResolver()).toBe(false);
      // BY IDENTITY, not by deep equality: the default has to be the input
      // array itself, which is what makes "byte-identical at single" a fact
      // rather than a claim about equivalent-looking output.
      const candidates = ['anthropic', 'openai'];
      await expect(
        resolveEligibleProviders(candidates, {
          task: 'chat',
          source: 'system',
          primarySlug: 'anthropic',
        })
      ).resolves.toBe(candidates);
    },
  },
  {
    seam: 'lib/app/rate-limit.ts',
    risk: 'a stray tier or rule would re-cap every install',
    assert: () => {
      registerAppRateLimits();
      // No app rules → the effective policy is the base policy BY IDENTITY.
      expect(getEffectiveRateLimitPolicy()).toBe(RATE_LIMIT_POLICY);
    },
  },
  {
    seam: 'lib/app/tenant-resolver.ts',
    risk: 'a stray resolver would pick an org for every request on every install',
    assert: () => {
      registerAppTenantResolver();
      // No resolver → the proxy strips the org header on every request.
      expect(hasTenantResolver()).toBe(false);
    },
  },
  {
    // PINNED, not deleted (`HB2`). Two registrations mounted OVER an upstream
    // slug rather than beside it — f-safety t-60's search, so each result says
    // whose material it is, and f-slots t-72's `fill_slot`, so one turn writes
    // a slot once — and the app's own: f-resources t-77's `suggest_resource`,
    // f-registers t-126's `set_register`, f-memory t-130's
    // `search_person_memory` and f-leanings t-137's `set_leaning`. What is pinned is the handler the dispatcher ends up
    // holding for each slug after the real lazy registration pass. A
    // registration under any other slug, or a built-in flush that ran after
    // ours, fails here. A stray registration of one of THESE classes is caught
    // by the count; one of a class this row has never heard of is not — the
    // spy sees every registration including the platform's built-ins, and
    // nothing on a call says which tier made it. The seam's roster is this
    // row's list, kept by hand.
    seam: 'lib/app/capabilities.ts',
    risk: 'a stray capability would be dispatchable on every install',
    assert: async () => {
      const { registerBuiltInCapabilities, __resetRegistrationForTests } =
        await import('@/lib/orchestration/capabilities/registry');
      const { capabilityDispatcher } = await import('@/lib/orchestration/capabilities/dispatcher');
      const { LabelledSearchKnowledgeCapability } =
        await import('@/lib/app/safety/labelled-search');
      const { GuardedFillSlotCapability } = await import('@/lib/app/slots/capture');
      const { SuggestResourceCapability } = await import('@/lib/app/resources/suggest');
      const { SetRegisterCapability } = await import('@/lib/app/voice/register-capability');
      const { SearchPersonMemoryCapability } = await import('@/lib/app/memory/search-capability');
      const { SetLeaningCapability } = await import('@/lib/app/voice/leaning-capability');
      const registerSpy = vi.spyOn(capabilityDispatcher, 'register');
      __resetRegistrationForTests();
      registerBuiltInCapabilities();
      const search = capabilityDispatcher.getHandler('search_knowledge_base');
      const capture = capabilityDispatcher.getHandler('fill_slot');
      const suggest = capabilityDispatcher.getHandler('suggest_resource');
      const register = capabilityDispatcher.getHandler('set_register');
      const memory = capabilityDispatcher.getHandler('search_person_memory');
      const leaning = capabilityDispatcher.getHandler('set_leaning');
      const ours = registerSpy.mock.calls.filter(([capability]) =>
        [
          LabelledSearchKnowledgeCapability,
          GuardedFillSlotCapability,
          SuggestResourceCapability,
          SetRegisterCapability,
          SearchPersonMemoryCapability,
          SetLeaningCapability,
        ].some((cls) => capability instanceof cls)
      );
      const appHandlers = [
        'search_knowledge_base',
        'fill_slot',
        'suggest_resource',
        'set_register',
        'search_person_memory',
        'set_leaning',
      ];
      registerSpy.mockRestore();
      expect(search).toBeInstanceOf(LabelledSearchKnowledgeCapability);
      expect(capture).toBeInstanceOf(GuardedFillSlotCapability);
      expect(suggest).toBeInstanceOf(SuggestResourceCapability);
      // f-registers t-126.
      expect(register).toBeInstanceOf(SetRegisterCapability);
      // f-memory t-130.
      expect(memory).toBeInstanceOf(SearchPersonMemoryCapability);
      // f-leanings t-137.
      expect(leaning).toBeInstanceOf(SetLeaningCapability);
      expect(ours).toHaveLength(6);
      expect(appHandlers.every((slug) => capabilityDispatcher.has(slug))).toBe(true);
      expect(initAppCapabilities()).toBeUndefined();
    },
  },
  {
    // PINNED, not deleted (`HB2`). §05 t-27 fills this with ONE contributor: her
    // voice block — the register a moment calls for, plus real passages of her
    // writing labelled by origin.
    //
    // The registry is core's and core exports no getter for it, so this reads
    // the `globalThis` store the context-builder docblock says it deliberately
    // keeps there. A DELTA rather than a snapshot, because the same store is
    // shared with the framework's own `module` registration and with whatever a
    // sibling row's `initApp()` has already put in it: what is pinned is that
    // OUR seam adds exactly one type, and which function is behind it.
    //
    // Behavioural reach into `buildContext` is
    // tests/unit/lib/app/voice/context-contributor.test.ts; the registration
    // itself, against a mocked registrar, is
    // tests/unit/lib/app/context-contributors.test.ts.
    seam: 'lib/app/context-contributors.ts',
    risk: 'a stray contributor would inject prompt context into every chat turn',
    assert: () => {
      const registry = (globalThis as { sunriseChatContextContributors?: Map<string, unknown> })
        .sunriseChatContextContributors;
      registry?.delete(VOICE_CONTEXT_TYPE);
      registry?.delete(FACILITATION_CONTEXT_TYPE);
      const before = new Set(registry?.keys() ?? []);

      expect(initAppContextContributors()).toBeUndefined();

      // §08 t-54 adds the second: the voice block on Daybreak's facilitation turns,
      // under the type Daybreak's surface pins — held equal to its constant here.
      expect(FACILITATION_CONTEXT_TYPE).toBe(FACILITATION_SURFACE_CONTEXT_TYPE);
      const added = [...(registry?.keys() ?? [])].filter((type) => !before.has(type));
      expect(added).toEqual([VOICE_CONTEXT_TYPE, FACILITATION_CONTEXT_TYPE]);
      expect(registry?.get(VOICE_CONTEXT_TYPE)).toBe(loadVoiceContext);
      expect(registry?.get(FACILITATION_CONTEXT_TYPE)).toBe(loadFacilitationVoiceContext);
    },
  },
  {
    seam: 'lib/app/admin-nav.ts',
    // PINNED TWICE OVER. Daybreak fills this bridge to register the framework's
    // own section, and §03 t-8 filled the leaf seam it then delegates to — so
    // what this row asserts is the COMPOSITION: the framework's section, ours
    // after it, and nothing else. The order is part of the contract (the sidebar
    // renders registration order), and a stray third section from either tier
    // still fails here.
    risk: 'a stray section here would appear in every Daybreak leaf’s admin sidebar',
    assert: () => {
      __resetNavRegistryForTests();
      initAppNav();
      expect(getRegisteredNavSections().map((section) => section.title)).toEqual([
        'Framework',
        'Lelanea',
      ]);
    },
  },
  {
    // PINNED, not deleted (`HB2`). §03 t-8 fills this so the waitlist t-7 writes
    // to is reachable — a row nobody can see is indistinguishable from a row that
    // was never written (`HB9`). The row still guards the shape: a second section
    // registered from the leaf, a renamed title that would collide with a core
    // section's React key, or a moved href all fail here.
    seam: 'lib/app/leaf-admin-nav.ts',
    risk: 'a stray section would appear in every Daybreak leaf’s admin sidebar',
    assert: () => {
      __resetNavRegistryForTests();
      initLeafAdminNav();
      const sections = getRegisteredNavSections();
      expect(sections).toHaveLength(1);
      expect(sections[0]?.title).toBe('Lelanea');
      expect(sections[0]?.items?.map((item) => item.href)).toEqual([
        '/admin/app/waitlist',
        '/admin/app/knowledge',
        '/admin/app/voice',
        // §08 t-53 — the agent's deadlines and the monthly limits.
        '/admin/app/agent',
        // f-budget t-97 — what this month cost, and who and what spent it. Its own
        // page beside the limits rather than a tab on them (owner, 22 Sept 2026).
        '/admin/app/cost',
        // f-safety t-63 — the crisis helplines, per region.
        '/admin/app/safety',
        // f-slots t-71 — the taxonomy, and every past version of each slot.
        '/admin/app/slots',
        // f-page-editor t-200 — each page and email, its words typed in place.
        '/admin/app/pages',
        // f-content-seeds t-91 — her documents, the journey text, the discovery
        // questions and the resources, edited, exported and imported.
        '/admin/app/content',
      ]);
    },
  },
  {
    seam: 'lib/app/public-nav.ts',
    risk: 'a stray non-null list would silently REPLACE the marketing nav',
    assert: () => {
      expect(publicNavItems).toBeNull();
      expect(footerNavItems).toBeNull();
      expect(footerLegalItems).toBeNull();
    },
  },
  {
    // PINNED, not deleted (`HB2`). §04 t-9 fills this so the platform header on
    // `/profile` and `/settings` stops pointing at the abandoned `/dashboard`.
    // The row still guards the shape: an accidental extra entry, a dropped
    // `adminOnly`, or a re-introduced `/dashboard` all fail here.
    seam: 'lib/app/protected-nav.ts',
    risk: 'a stray non-null list would silently REPLACE the authenticated nav',
    assert: () => {
      expect(protectedNavItems?.map((item) => item.href)).toEqual([
        '/app',
        '/profile',
        '/settings',
        '/admin',
      ]);
      expect(protectedNavItems?.map((item) => item.label)).toEqual([
        'Lelanea',
        'Profile',
        'Settings',
        'Admin',
      ]);
      // The product has no `/dashboard`. This is the defect the row was pinned
      // for, so it is asserted directly rather than implied by the list above.
      expect(protectedNavItems?.some((item) => item.href === '/dashboard')).toBe(false);
      expect(protectedNavItems?.filter((item) => item.adminOnly).map((i) => i.href)).toEqual([
        '/admin',
      ]);
    },
  },
  {
    // PINNED, not deleted (`HB2`). §04 t-9 lands every door into the app at the
    // shell. Route and label are pinned together: a route without its label is
    // how a fork ends up sending users to `/app` behind a button still saying
    // "Dashboard", which is the same mismatch, only quieter.
    seam: 'lib/app/auth-landing.ts',
    risk: 'a stray value would send every install somewhere else after login',
    assert: () => {
      expect(appAuthLandingRoute).toBe('/app');
      expect(appAuthLandingLabel).toBe('Lelanea');
      // The label names the PRODUCT, not a view. "Your journey" is a nav item
      // pointing at `/app/journey`, so using it here made one phrase mean two
      // destinations. Owner ruling, 10 September 2026.
      expect(appAuthLandingLabel).not.toBe('Your journey');
    },
  },
  {
    seam: 'lib/app/footer.ts',
    risk: 'a stray value would rewrite — or silently remove — the attribution line on every install, on both the public and authenticated footers',
    assert: () => expect(footerCopyright).toBeNull(),
  },
  {
    // PINNED, not deleted (`HB2`). §06 t-41 fills this seam with Lelanea's
    // welcome and invitation. Upstream this row asserts the seam overrides
    // NOTHING; here it asserts it overrides EXACTLY those two, so a third
    // template swapped without a decision — or one of these two silently
    // dropped — still fails here. `verifyEmail`, `resetPassword` and
    // `changeEmailApproval` stay on the platform default on purpose.
    seam: 'lib/app/emails.ts',
    risk: 'a stray override would swap an auth email for every install',
    // `importActual`, for the reason the brand row gives: tests/setup.ts pins
    // this seam to `{}` for the whole suite, and asserting against the mock
    // would be true by construction.
    assert: async () => {
      const seam = await vi.importActual<typeof import('@/lib/app/emails')>('@/lib/app/emails');
      expect(Object.keys(seam.emailOverrides).sort()).toEqual(['invitation', 'welcome']);
      expect(seam.emailOverrides.welcome).toBe(WelcomeEmail);
      expect(seam.emailOverrides.invitation).toBe(InvitationEmail);
    },
  },
  {
    seam: 'lib/app/waitlist-config.ts',
    risk: 'a stray config would open a public join form, an admin page and a table of strangers’ addresses on every install',
    assert: async () => {
      // `importActual`, NOT a plain import: tests/setup.ts pins this seam to
      // `null` for every other file, so a plain import would assert the pin.
      const seam = await vi.importActual<typeof import('@/lib/app/waitlist-config')>(
        '@/lib/app/waitlist-config'
      );
      expect(seam.waitlistConfig).toBeNull();
    },
  },
  {
    // PINNED, not deleted (`HB2`). §03 t-7 fills this seam with the waitlist,
    // §06 t-15 with the acknowledgement ledger. Upstream this row asserts the
    // seam contributes NOTHING; here it asserts it contributes EXACTLY those two
    // and nothing else, which keeps every property the empty version protected:
    // a third table declared without a decision, a section name colliding with
    // the framework tier's, or a collector returning a key nothing declared all
    // still fail here.
    //
    // The two halves are pinned together on purpose. A declared section MUST
    // appear in what the collector returns — `exportUserData()` throws if one is
    // missing — so asserting the declaration alone would leave the half that
    // actually reaches the data subject unguarded.
    seam: 'lib/app/leaf-data-export.ts',
    risk: 'a stray collector would leak leaf rows into every subject-access export, and a stray declaration would pre-account for a table nobody decided about',
    assert: async () => {
      // Derived from `prisma/schema/app.prisma` on disk rather than written out,
      // so this says "EVERY leaf table is accounted for" — the property core's
      // coverage guard enforces — and a table added without a decision fails
      // here rather than only in that guard.
      const appModels = modelsInSchemaFiles((file) => file === 'app.prisma');
      expect(appModels).toEqual([
        'AppAcknowledgement',
        'AppAgentSettings',
        'AppContentDraft',
        'AppCrisisCopy',
        'AppCrisisRegion',
        'AppDiscoveryDraft',
        'AppDiscoveryQuestion',
        'AppDiscoveryQuestionRevision',
        'AppDocumentCollection',
        'AppFoundationalDocument',
        'AppFoundationalDocumentRevision',
        'AppJourney',
        'AppJourneyEntry',
        'AppJourneyModule',
        'AppJourneyModuleRevision',
        'AppJourneyTier',
        'AppJourneyTierRevision',
        'AppKnowledgeDesignation',
        'AppMemoryEmbedding',
        'AppPage',
        'AppPageRevision',
        'AppQuestionSet',
        'AppQuestionSetRevision',
        'AppResource',
        'AppResourceCollection',
        'AppResourceRevision',
        'AppResourceWords',
        'AppResourceWordsRevision',
        'AppSafetyEvent',
        'AppSlotDefinition',
        'AppSlotDefinitionRevision',
        'AppTurn',
        'AppTurnSlotWrite',
        'AppUserBudget',
        'AppVoiceComparison',
        'AppVoiceComparisonArm',
        'AppVoiceGoldenSet',
        'AppVoiceGoldenSetRevision',
        'AppVoiceOverlay',
        'AppVoiceOverlayRevision',
        'AppVoiceOverlaySet',
        'AppVoiceOverlaySetRevision',
        'AppWaitlistEntry',
      ]);

      // Reading the registry triggers the lazy init, which runs the bridge:
      // framework tier first, then this seam. `initLeafSubjectSources()` is
      // idempotent by model, so it cannot be measured as a delta after that —
      // what is asserted instead is the state it is responsible for producing.
      __resetAppSubjectSourceRegistryForTests();
      initLeafSubjectSources();
      const sources = getAppSubjectSources();
      const excluded = getAppExcludedSubjectSources();

      const accounted = new Set([
        ...sources.map((entry) => entry.model),
        ...excluded.map((entry) => entry.model),
      ]);
      expect(appModels.filter((model) => !accounted.has(model))).toEqual([]);

      const waitlist = sources.find((entry) => entry.model === 'AppWaitlistEntry');
      expect(waitlist).toMatchObject({ section: 'waitlist', disposition: 'export' });
      const acknowledgements = sources.find((entry) => entry.model === 'AppAcknowledgement');
      expect(acknowledgements).toMatchObject({
        section: 'acknowledgements',
        disposition: 'export',
      });
      // §08 t-53 — a spending limit an admin set for one person is about that
      // person, so it is exported to them, never excluded.
      const budget = sources.find((entry) => entry.model === 'AppUserBudget');
      expect(budget).toMatchObject({ section: 'budget', disposition: 'export' });
      // §08 t-54 — a person's turn records (what model and version answered,
      // what it cost) are about that person, so exported to them.
      const turns = sources.find((entry) => entry.model === 'AppTurn');
      expect(turns).toMatchObject({ section: 'turns', disposition: 'export' });
      // f-safety t-58 — that the crisis path answered someone is about them, so
      // it is exported to them (the words never were stored).
      const safety = sources.find((entry) => entry.model === 'AppSafetyEvent');
      expect(safety).toMatchObject({ section: 'safety', disposition: 'export' });
      // f-memory t-129 — which of a person's messages are in their memory index
      // is about them, so it is exported to them (never the vectors).
      const memory = sources.find((entry) => entry.model === 'AppMemoryEmbedding');
      expect(memory).toMatchObject({ section: 'memory', disposition: 'export' });
      // f-journey-record t-145 — the journey record is the person's, drafts
      // included, so it is exported to them.
      const journeyRecord = sources.find((entry) => entry.model === 'AppJourneyEntry');
      expect(journeyRecord).toMatchObject({ section: 'journeyRecord', disposition: 'export' });
      // f-introduction t-208 — unfinished reflections are the person's own words.
      const unfinished = sources.find((entry) => entry.model === 'AppDiscoveryDraft');
      expect(unfinished).toMatchObject({
        section: 'unfinishedReflections',
        disposition: 'export',
      });
      // Eight of ours are excluded, and only those eight. `AppKnowledgeDesignation`
      // holds a note about a FILE she uploaded — what it is for, and on what terms
      // we may use it; the two `AppVoiceComparison*` tables hold which version of
      // her voice was heard, when, and what it was told. `AppWaitlistEntry` and
      // `AppAcknowledgement` hold personal data and must never join this list.
      // (The registry also holds the framework tier's exclusions, so filter to
      // ours.)
      expect(excluded.map((entry) => entry.model).filter((m) => appModels.includes(m))).toEqual([
        'AppKnowledgeDesignation',
        'AppVoiceComparison',
        'AppVoiceComparisonArm',
        // §08 t-53 — the settings singleton: deadlines and the default limit.
        // Who changed it is in the admin audit log, not on the row.
        'AppAgentSettings',
        // f-safety t-63 — the crisis resource's copy and regions. Content, not
        // people; who edited or signed off is in the admin audit log.
        'AppCrisisCopy',
        'AppCrisisRegion',
        // f-slots t-70 — the authored taxonomy and its version history. The
        // QUESTIONS, not the answers: what the app has learned about a subject
        // is a `framework_slot_value`, declared by the framework tier. If a
        // leaf-owned table ever holds a slot VALUE, it belongs in `sources`
        // above, not here.
        'AppSlotDefinition',
        'AppSlotDefinitionRevision',
        // f-content-seeds t-86 — her foundational documents and their history.
        // Words, not people; who agreed to which version is `AppAcknowledgement`,
        // a source above. The revision keeps an editing admin's id, and its
        // reason says so.
        'AppDocumentCollection',
        'AppFoundationalDocument',
        'AppFoundationalDocumentRevision',
        // f-page-editor t-199 — the words each page and email owns.
        'AppPage',
        'AppPageRevision',
        // f-page-editor t-200 — words not yet published.
        'AppContentDraft',
        // f-content-seeds t-87 — the journey's text, the discovery questions and
        // the resource library, and their history. Words, not people. The six
        // revisions keep an editing admin's id, and their reasons say so.
        'AppJourney',
        'AppJourneyTier',
        'AppJourneyTierRevision',
        'AppJourneyModule',
        'AppJourneyModuleRevision',
        'AppQuestionSet',
        'AppQuestionSetRevision',
        'AppDiscoveryQuestion',
        'AppDiscoveryQuestionRevision',
        'AppResourceCollection',
        'AppResource',
        'AppResourceRevision',
        'AppResourceWords',
        'AppResourceWordsRevision',
        // f-slots t-72 — the retry guard's ledger. A slug, a version number and
        // a timestamp, kept so a re-run turn cannot record one thing twice. The
        // rule above still holds and this row is the edge case that tests it:
        // it is ABOUT a slot value without BEING one. What was learned is the
        // `framework_slot_value`; the turn is this bundle's `turns` section.
        // f-content-seeds t-88 — the context-selected layer of her voice.
        // Guidance to the assistant about its own register, never anything
        // about the person it speaks to.
        'AppVoiceOverlaySet',
        'AppVoiceOverlaySetRevision',
        'AppVoiceOverlay',
        'AppVoiceOverlayRevision',
        'AppVoiceGoldenSet',
        'AppVoiceGoldenSetRevision',
        'AppTurnSlotWrite',
      ]);
      // The reason is shown to the data subject VERBATIM in `meta.excluded`, and
      // is what lets them tell "we hold nothing about you" apart from "we decided
      // not to give it to you". An empty or placeholder reason would pass the
      // coverage guard and fail that reader.
      //
      // It has to be true for EVERY subject who could read it, and this row was
      // pinned on a sentence that was not: "it holds nothing about you" is false
      // for an administrator, because `designatedBy` retains the id of whoever
      // last set the designation — deliberately without an FK, so the note
      // survives that person's account. Raised by /code-review on t-25. The
      // assertion now pins the disclosure rather than the reassurance, because
      // the reassurance is the half that was wrong.
      const designation = excluded.find((entry) => entry.model === 'AppKnowledgeDesignation');
      expect(designation?.reason).toMatch(/says nothing about you/i);
      expect(designation?.reason).toMatch(/administrator/i);
      expect(designation?.reason).toMatch(/account id/i);

      // Same reader, same rule, opposite fact: these two really do hold nothing
      // about anybody, so the reason is allowed to say so — and the assertion
      // pins the sentence rather than the presence, because a placeholder reason
      // passes the coverage guard and fails the person reading the bundle. The
      // admin who queued a comparison is on the platform's own evaluation-run
      // row; copying it here would have made this reason untrue the same way the
      // designation's first one was.
      for (const model of ['AppVoiceComparison', 'AppVoiceComparisonArm', 'AppAgentSettings']) {
        const row = excluded.find((entry) => entry.model === model);
        expect(row?.reason).toMatch(/no (information about any person|answer or account)/i);
      }

      // The collector's half of the same contract: every section this seam
      // DECLARES must appear in what it RETURNS, as an array, even when the
      // subject has no rows. `undefined` counts as missing — `JSON.stringify`
      // drops the key — so the assertion is on the key set, not on truthiness.
      const collected = await collectLeafSubjectData({
        userId: 'user-1',
        email: 'user@example.com',
      });
      const leafSections = sources
        .filter((entry) => appModels.includes(entry.model))
        .map((entry) => entry.section)
        .sort();
      expect(Object.keys(collected).sort()).toEqual(leafSections);
      expect(collected.waitlist).toEqual([]);
      expect(collected.acknowledgements).toEqual([]);
      expect(collected.budget).toEqual([]);
    },
  },
  {
    seam: 'lib/app/data-export.ts',
    // PINNED (Daybreak fills this bridge): it contributes the framework tier's
    // manifest and delegates the rest to `leaf-data-export.ts` (row above). The
    // empty contract moved there; what is pinned here is that the bridge declares
    // EXACTLY the framework manifest — nothing extra, and nothing missing.
    //
    // Only the declaration half runs. `collectAppSubjectData()` reaches real
    // Prisma through the framework collector, and proving those queries execute
    // is `npm run smoke:export`'s job against a live database — a unit test
    // mocking Prisma could only assert what the mock returned.
    risk: 'a stray declaration would pre-account for a table nobody decided about, silencing the fork-accounting rule in export-sources.test.ts for that model',
    // Derived from `prisma/schema/framework-*.prisma` on disk, NOT from the
    // framework manifest — the ESLint boundary forbids app-shell code importing
    // `@/lib/framework`, and this file is app-shell. Reading the schema is also
    // the stronger pin: it says the bridge accounts for EVERY framework model,
    // which is the property core's coverage guard enforces, rather than that it
    // agrees with a constant it derives from anyway.
    assert: () => {
      const frameworkModels = modelsInSchemaFiles((file) => file.startsWith('framework-'));
      // LELANEA: the bridge accounts for BOTH tiers — it calls the framework's
      // declaration and then the leaf's. Upstream this row compares against the
      // framework models alone; a leaf that filled `leaf-data-export.ts` has to
      // add its own schema file to the expected side rather than loosening the
      // comparison, or the row stops noticing an unaccounted framework table.
      const appModels = modelsInSchemaFiles((file) => file === 'app.prisma');
      const expected = [...frameworkModels, ...appModels].sort();

      // A regex that quietly stopped matching would make the comparison below
      // vacuously true on both sides.
      expect(frameworkModels.length).toBeGreaterThan(5);

      __resetAppSubjectSourceRegistryForTests();
      // Reading triggers the lazy init, so this exercises the REAL seam.
      const accounted = [
        ...getAppSubjectSources().map((entry) => entry.model),
        ...getAppExcludedSubjectSources().map((entry) => entry.model),
      ].sort();

      expect(accounted).toEqual(expected);
    },
  },
  {
    seam: 'lib/app/org-export.ts',
    // PINNED (Daybreak fills this bridge, Sunrise 0.15.0 §109 t-737): it registers the framework
    // tier's org-export manifest, then delegates to the reserved `leaf-org-export.ts` (row below).
    // What is pinned is that the registry accounts for EXACTLY the framework's `orgId` models,
    // derived from the schema on disk for the same reason as the `data-export.ts` row above.
    risk: 'a stray source would read a table into every install\u2019s org export \u2014 and pre-account for an orgId model nobody decided about, silencing the org-manifest coverage rule for it',
    assert: () => {
      const schemaDir = path.join(process.cwd(), 'prisma', 'schema');
      const frameworkModels = readdirSync(schemaDir)
        .filter((file) => file.startsWith('framework-') && file.endsWith('.prisma'))
        .flatMap((file) => [
          ...readFileSync(path.join(schemaDir, file), 'utf8').matchAll(/^model\s+(\w+)\s*\{/gm),
        ])
        .map((match) => match[1])
        .sort();
      expect(frameworkModels.length).toBeGreaterThan(5);

      __resetAppOrgSourceRegistryForTests();
      // The reads trigger the lazy init, so this exercises the REAL file.
      const accounted = [
        ...getAppOrgSources().map((entry) => entry.model),
        ...getAppExcludedOrgSources().map((entry) => entry.model),
      ].sort();
      // LELANEA — pinned, not deleted (`HB2`): the bridge reaches our filled
      // `leaf-org-export.ts`, so the registry holds the framework's models AND
      // every one of ours, and nothing else.
      const appModels = modelsInSchemaFiles((file) => file === 'app.prisma');
      expect(accounted).toEqual([...frameworkModels, ...appModels].sort());
      expect(appOrgDeclarationsFailed()).toBe(false);
    },
  },
  {
    seam: 'lib/app/leaf-org-export.ts',
    // PINNED, not deleted (`HB2`). Daybreak 0.6.0 (t-112) filled the org export
    // with every Lelanea table; the 0.9.0 sync (t-174) moved them here from
    // `leafOrgSources()`. Every leaf table carries `orgId`, so every one is a
    // source, none is excluded, and nothing else is ours. A table added without
    // a decision fails here, derived from `app.prisma` on disk.
    risk: 'a stray source would read a leaf table into every Daybreak leaf\u2019s org export, and a stray declaration would pre-account for an orgId model nobody decided about',
    assert: () => {
      const appModels = modelsInSchemaFiles((file) => file === 'app.prisma');
      expect(appModels.length).toBeGreaterThan(30);

      __resetAppOrgSourceRegistryForTests();
      // The read runs the bridge, framework first, then this seam.
      const ours = getAppOrgSources().filter((entry) => appModels.includes(entry.model));
      expect(ours.map((entry) => entry.model).sort()).toEqual(appModels);
      expect(ours.every((entry) => entry.disposition === 'export')).toBe(true);
      expect(getAppExcludedOrgSources().filter((entry) => appModels.includes(entry.model))).toEqual(
        []
      );

      // Idempotent: a second run adds nothing (the registry drops a repeat).
      const sourcesBefore = getAppOrgSources();
      initLeafOrgSources();
      expect(getAppOrgSources()).toEqual(sourcesBefore);
      expect(appOrgDeclarationsFailed()).toBe(false);
    },
  },
  {
    seam: 'lib/app/owner-classification.ts',
    risk: 'a stray classification would switch the data layer’s owner check on for a model nobody decided was private — refusing reads the product means to allow — or pre-classify a fork model nobody looked at, silencing the coverage guard for it',
    // PINNED (Daybreak fills this bridge, Sunrise 0.15.0 §115): it classifies the framework's
    // user-linked models, then delegates to the reserved `leaf-owner-classification.ts` (row
    // below). What is pinned is the exact set, by model name (the ESLint boundary forbids this
    // app-shell file importing `@/lib/framework`), and that none is enforced: switching the data
    // layer's owner check on for a framework model is a reviewed change of its own.
    assert: () => {
      __resetAppOwnerClassificationForTests();
      // The read triggers the lazy init, so this exercises the REAL file.
      const classified = appOwnerClassifications();
      // LELANEA — pinned, not deleted (`HB2`): the framework's eleven, then
      // ours from `leaf-owner-classification.ts` (row below), by name.
      expect(Object.keys(classified).sort()).toEqual(
        [
          'FacilitationGraph',
          'FacilitationGraphVersion',
          'FacilitationPolicy',
          'FrameworkJourneyNudge',
          'JourneyEvent',
          'ModuleVersion',
          'ModuleWorkflowBinding',
          'SlotValue',
          'StructureChangeProposal',
          'UserJourney',
          'UserNodeState',
          ...Object.keys(LEAF_OWNER_CLASSIFICATION),
        ].sort()
      );
      expect(
        Object.values(classified).filter((c) => c.kind === 'personal' && c.enforced === true)
      ).toEqual([]);
    },
  },
  {
    seam: 'lib/app/leaf-owner-classification.ts',
    risk: 'a stray classification would switch the data layer’s owner check on for a leaf model nobody decided was private, or pre-classify one nobody looked at, silencing the coverage guard for it',
    // PINNED, not deleted (`HB2`). The Daybreak 0.9.0 sync (t-174) classified
    // every Lelanea model that links to a person: nine personal, fourteen
    // authored content whose user column is the admin. None enforced — turning
    // the data layer's owner check on for one of ours is its own reviewed change.
    assert: () => {
      expect(
        Object.entries(LEAF_OWNER_CLASSIFICATION)
          .filter(([, c]) => c.kind === 'personal')
          .map(([model]) => model)
          .sort()
      ).toEqual([
        'AppAcknowledgement',
        'AppDiscoveryDraft',
        'AppJourneyEntry',
        'AppMemoryEmbedding',
        'AppSafetyEvent',
        'AppTurn',
        'AppTurnSlotWrite',
        'AppUserBudget',
        'AppWaitlistEntry',
      ]);
      expect(
        Object.values(LEAF_OWNER_CLASSIFICATION).filter((c) => c.kind === 'not-personal')
      ).toHaveLength(14);
      expect(
        Object.values(LEAF_OWNER_CLASSIFICATION).filter(
          (c) => c.kind === 'personal' && c.enforced === true
        )
      ).toEqual([]);

      // The read runs the bridge, framework first (row above), then this seam,
      // and holds exactly what the seam declares; a second run adds nothing.
      __resetAppOwnerClassificationForTests();
      const before = appOwnerClassifications();
      for (const [model, classification] of Object.entries(LEAF_OWNER_CLASSIFICATION)) {
        expect(before[model]).toEqual(classification);
      }
      initLeafOwnerClassification();
      expect(appOwnerClassifications()).toEqual(before);
    },
  },
  {
    seam: 'lib/app/tenancy-classification.ts',
    risk: 'a stray classification would take a model out of the coverage guard’s question on every install, put routes writing it under the shared-settings rule, or — as system on a model with orgId — leave its rows out of row isolation',
    assert: () => {
      __resetAppTenancyClassificationForTests();
      // The read triggers the lazy init, so this exercises the REAL file.
      expect(appTenancyClassifications().size).toBe(0);
    },
  },
  {
    seam: 'lib/app/bootstrap.ts',
    // PINNED (Daybreak fills this bridge): it boots the framework tier and runs
    // the module sync. Both are isolated in try/catch inside the seam, so the
    // contract this row still holds is that boot NEVER rejects into
    // instrumentation — a framework or DB failure must degrade, not crash the
    // server. The empty contract moves to `leaf-bootstrap.ts` (row below).
    risk: 'a rejection here would take down server startup for every Daybreak leaf',
    // That instrumentation calls this in all envs, try/catch-isolated, is
    // covered by tests/unit/instrumentation.test.ts.
    assert: async () => {
      await expect(initApp()).resolves.toBeUndefined();
    },
  },
  {
    // PINNED, not deleted (`HB2`). Four things are registered here, each pinned
    // by identity or by count as well as by name.
    //
    // §05 t-12: the seventeen journey modules, each a `ModuleDefinition` with
    // an empty interior. The framework's boot sync upserts a `framework_module`
    // row per registered slug, so an eighteenth registration here would grow
    // the admin list and the map without a decision, and a missing one would
    // leave a module the drawer names with no row to point at.
    //
    // The waitlist's erasure hook lived here until the Daybreak 0.9.0 sync
    // (t-174) moved it to `leaf-erasure.ts`; it is pinned on that row.
    seam: 'lib/app/leaf-bootstrap.ts',
    risk: 'a stray registration would run one-time work on every boot; a MISSING one would leave a journey module with no row, or the agent\u2019s turns unrecorded',
    assert: async () => {
      __resetModuleRegistryForTests();
      await expect(initLeafApp()).resolves.toBeUndefined();

      const modules = getRegisteredModules();
      expect(modules).toHaveLength(LELANEA_MODULE_COUNT);
      expect(modules.map((m) => m.slug)).toEqual(getModuleDefinitions().map((d) => d.slug));

      // §08 t-54: the facilitation turn hook (divergences Row 18) — the agent's turns
      // claimed by id and recorded. By identity, and not the pass-through the
      // framework falls back to when nothing registered.
      __resetFacilitationTurnHookForTests();
      expect(getFacilitationTurnHook()).toBe(passThroughFacilitationTurn);
      await initLeafApp();
      expect(getFacilitationTurnHook()).toBe(runRecordedTurn);

      // f-safety t-61: the voice agent is kept off Sunrise's consumer chat route
      // (divergences Row 21) — exactly its slug, and nothing else by accident.
      resetConsumerChatExclusions();
      expect(isExcludedFromConsumerChat(VOICE_AGENT_SLUG)).toBe(false);
      await initLeafApp();
      expect(isExcludedFromConsumerChat(VOICE_AGENT_SLUG)).toBe(true);
      expect(isExcludedFromConsumerChat('some-other-agent')).toBe(false);

      // f-slots t-70: the global slot definition provider (divergences Row 22).
      // Pinned BEHAVIOURALLY rather than by identity, because identity is what
      // the seam does not expose — and because the thing worth protecting is
      // that a provider is registered AND that it reads the taxonomy table.
      // Without the registration the framework's global pass returns
      // `no_provider` and writes nothing, silently: the entire taxonomy would be
      // missing from `framework_slot_definition` with nothing failing.
      __resetGlobalSlotDefinitionProviderForTests();
      const findMany = vi.mocked(prisma.appSlotDefinition.findMany);
      await expect(syncGlobalSlotDefinitions()).resolves.toEqual({ status: 'no_provider' });
      expect(findMany).not.toHaveBeenCalled();

      await initLeafApp();
      // `empty` — not `no_provider` — is the proof the provider ran: the mock
      // returns no rows, and the pass reads that as a fluke and writes nothing.
      await expect(syncGlobalSlotDefinitions()).resolves.toEqual({ status: 'empty' });
      expect(findMany).toHaveBeenCalledTimes(1);
      // `isActive: true` is pinned here as well as in the store's own test,
      // because it is the whole retirement mechanism seen from the seam: a
      // provider that returned retired rows would have the sync reactivate
      // every slug an admin had retired, on every boot.
      expect(findMany.mock.calls[0]?.[0]).toMatchObject({ where: { isActive: true } });
    },
  },
  {
    // PINNED, not deleted (`HB2`). §05 t-25 fills this with ONE contributor — the
    // rule that keeps voice-designated material off `search_knowledge_base`.
    //
    // The row keeps asserting only that init returns cleanly, which is all it
    // ever asserted: the resolver exports no way to READ back its registry, and
    // adding one would be an edit to a Sunrise-owned file for a test's
    // convenience. WHICH contributor is registered, and that there is exactly
    // one, is pinned in tests/unit/lib/app/voice/corpus-access.test.ts against a
    // mocked registry — named here so the pin is findable from the seam.
    seam: 'lib/app/knowledge-access-contributors.ts',
    risk: 'a stray contributor would widen every restricted agent’s document access',
    assert: () => expect(initAppKnowledgeAccessContributors()).toBeUndefined(),
  },
  {
    seam: 'lib/app/guard-floor-contributors.ts',
    risk: 'a stray contributor would raise the guard floor on every install',
    assert: () => expect(initAppGuardFloorContributors()).toBeUndefined(),
  },
  {
    // PINNED, not deleted (`HB2`). f-safety t-60 fills this with ONE observer: a
    // guard flagging a message on one of the agent's seats writes a `misuse`
    // safety event. Driven through the real emitter, so the pin is on what
    // the registration DOES: the agent's seat is recorded, and a turn on any
    // other surface is not. The observer's own branches are in
    // tests/unit/lib/app/safety/misuse.test.ts.
    seam: 'lib/app/guard-event-contributors.ts',
    risk: 'a stray observer would receive every install’s inline-chat guard events',
    assert: async () => {
      const { emitGuardEvent, __resetGuardEventContributorsForTests } =
        await import('@/lib/orchestration/chat/guard-events');
      const { prisma } = await import('@/lib/db/client');
      const create = vi.mocked(prisma.appSafetyEvent.create);
      create.mockClear();
      __resetGuardEventContributorsForTests();
      const turn = { agentId: 'a', userId: 'u', conversationId: 'c' };

      emitGuardEvent({ ...turn, contextType: 'chat' }, 'input', 'log_only');
      emitGuardEvent(
        { ...turn, contextType: 'facilitation', contextId: 'onboarding' },
        'input',
        'log_only'
      );
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({ kind: 'misuse', seat: 'onboarding', guard: 'input' }),
      });
      expect(initAppGuardEventContributors()).toBeUndefined();
    },
  },
  {
    seam: 'lib/app/agent-fields.ts',
    risk: 'a stray descriptor would add a field to every install’s agent form',
    assert: () => expect(appAgentFields).toEqual([]),
  },
  {
    // PINNED, not deleted (`HB2`). §04 t-9 puts the shell behind the edge gate.
    // Exactly one entry: `/profile` and `/settings` are core protected routes
    // that the platform merges in, and re-listing them here would read as this
    // fork owning them.
    seam: 'lib/app/protected-routes.ts',
    risk: 'a stray path would put a public route behind auth on every install',
    assert: () => expect(appProtectedRoutes).toEqual(['/app']),
  },
  {
    seam: 'lib/app/credential-paths.ts',
    risk: 'a stray pattern would blank a route word out of every install’s logs and analytics',
    assert: () => expect(appCredentialPaths).toEqual([]),
  },
  {
    seam: 'lib/app/env.ts',
    risk: 'a stray key would make an unset env var fail boot on every install',
    // FILLED BY THIS LEAF. Upstream this row asserts `{}`. Lelanea declares one
    // key, the live palette (t-204). Unset or unknown parses to the default, so
    // the risk this row guards still cannot happen.
    assert: () => {
      expect(appEnvSchema.parse({})).toEqual({ LELANEA_PALETTE: 'earth' });
      expect(appEnvSchema.parse({ LELANEA_PALETTE: 'teal' })).toEqual({ LELANEA_PALETTE: 'earth' });
    },
  },
  {
    seam: 'lib/app/eslint.config.mjs',
    risk: 'a stray flat-config block would apply lint rules to every fork',
    // FILLED BY THIS LEAF. Upstream this row asserts `[]`. Lelanea spreads three
    // blocks — the global ignore for `.context/app/planning/`, the boundary that keeps her material readable only as seed input,
    // and the block that lets a leaf test under `tests/**/lib/app/**` import the
    // framework it exercises — so the row is PINNED to those two rather than
    // deleted: deleting it would stop noticing the NEXT block, and a lint block
    // added here applies to the whole repo.
    //
    // Pin the count, the names, the file globs and the rule, not the message
    // text, so rewording a lint message is not a test change. BOTH blocks' globs
    // are pinned because that is the whole risk on each: the second widened to
    // `app/**` would lift the framework ban from the shell, and the first's
    // `ignores` is the list of places allowed to read her material — it said
    // `lib/app/content/**` until t-89, which let the barrel import two drafted
    // files and hand them to 347 import paths. It then briefly said
    // `prisma/seeds/**` too, which would have let a seed write rows its Zod
    // schema never saw; the entry is gone and a seed reads through its builder.
    // Both blocks' behaviour is
    // asserted in `tests/unit/lib/app/content/eslint-boundary.test.ts`, and the
    // reachability the lint rule cannot see in
    // `tests/unit/lib/app/content/runtime-import-graph.test.ts`; this row only
    // asserts that the seam still holds exactly what we think.
    //
    // The root eslint.config.mjs spreads this array last; that spread itself is
    // exercised by every `npm run lint` run.
    assert: () => {
      expect(appEslintConfig).toHaveLength(3);
      expect(appEslintConfig[0]).toMatchObject({
        name: 'lelanea/content-json-boundary',
        ignores: ['lib/app/content/seed-input/**', 'tests/**'],
        rules: { 'no-restricted-syntax': expect.arrayContaining(['error']) },
      });
      expect(appEslintConfig[1]).toMatchObject({
        name: 'lelanea/leaf-tests-may-import-framework',
        files: ['tests/**/lib/app/**/*.{ts,tsx}'],
        rules: { 'no-restricted-imports': expect.arrayContaining(['error']) },
      });
      // t-190: a GLOBAL ignore (only `name` and `ignores`), so the root config
      // needs no edit. Pinned exactly: any other key would turn it into a block
      // that ignores files only for itself, and every planning file would lint.
      expect(appEslintConfig[2]).toEqual({
        name: 'lelanea/planning-is-not-source',
        ignores: ['.context/app/planning/**'],
      });
    },
  },
  {
    seam: 'lib/app/jobs.ts',
    risk: 'a stray job would run on every install\u2019s maintenance tick',
    // PINNED, not deleted (`HB2`). f-memory fills this with TWO jobs, both per
    // org (no scope declared, so the safe default): the memory index's backfill
    // (t-129) and the deleted-conversation sweep (t-128). A third job, or either
    // bypassing the org scope, still fails here.
    assert: () => {
      __resetAppJobsForTests();
      // getAppJobs() triggers the lazy init, so this exercises the REAL seam.
      const jobs = getAppJobs();
      expect(jobs.map((job) => job.name)).toEqual([
        'app:memory-index-backfill',
        'app:deleted-conversation-sweep',
      ]);
      expect(jobs.map((job) => job.scope)).toEqual([undefined, undefined]);
    },
  },
  {
    seam: 'lib/app/erasure.ts',
    // PINNED (Daybreak fills this bridge, Sunrise 0.16.0 §122): it registers the framework's one
    // erasure hook (binding templates) and its one stale writer (the module dispatcher), then
    // delegates to the reserved `leaf-erasure.ts` (row below). Pinned to exactly those, so a stray
    // second registration still fails.
    risk: 'a stray hook would run inside every account erasure on every install \u2014 deleting external data, or scrubbing rows, that the install never asked it to touch',
    assert: () => {
      __resetErasureCleanupHooksForTests();
      // getErasureCleanupHooks() triggers the lazy init, so this exercises the REAL seam.
      // LELANEA — pinned, not deleted (`HB2`): the framework's hook, then ours
      // from `leaf-erasure.ts` (row below).
      expect(getErasureCleanupHooks().map((hook) => hook.name)).toEqual([
        'framework:module-workflow-binding-templates',
        WAITLIST_ERASURE_HOOK,
      ]);
      expect(getAppStaleWriters().map((w) => `${w.file}#${w.model}`)).toEqual([
        'lib/framework/modules/workflow-bindings/dispatch.ts#AiWorkflowExecution',
      ]);
    },
  },
  {
    seam: 'lib/app/leaf-erasure.ts',
    risk: 'a stray hook would run inside every account erasure on every Daybreak leaf, and a stray stale writer would excuse a file the guard should have flagged',
    // PINNED, not deleted (`HB2`). §03 t-7: the waitlist's Art. 17 erasure
    // hook, because `app_waitlist_entry` is keyed by email and the FK cascade
    // cannot reach the rows of anyone who joined before signing up. Registered
    // from `leaf-bootstrap.ts` until the Daybreak 0.9.0 sync (t-174). A hook
    // registered TWICE under different names would run the same delete twice
    // inside the erasure transaction. No stale writer: nothing of ours writes a
    // column erasure scrubs in place (`stale-writers.test.ts` holds that).
    assert: () => {
      // The read runs the bridge, which registers the framework's hook and
      // writer first (pinned in the row above), then ours.
      __resetErasureCleanupHooksForTests();
      const hooks = getErasureCleanupHooks().filter((hook) => !hook.name.startsWith('framework:'));
      expect(hooks.map((hook) => hook.name)).toEqual([WAITLIST_ERASURE_HOOK]);
      // In-transaction phase, not the best-effort external one: a throw must
      // roll the erasure back rather than being logged and swallowed.
      expect(hooks[0]?.scrubInTransaction).toBe(eraseWaitlistEntriesForUser);
      expect(hooks[0]?.cleanupExternal).toBeUndefined();
      expect(getAppStaleWriters().filter((w) => !w.file.startsWith('lib/framework/'))).toEqual([]);

      // Idempotent by name: a second run replaces rather than duplicates.
      const hooksBefore = getErasureCleanupHooks().map((hook) => hook.name);
      initLeafErasureHooks();
      expect(getErasureCleanupHooks().map((hook) => hook.name)).toEqual(hooksBefore);
    },
  },
  {
    // PINNED, not deleted (`HB2`). §03 t-46 fills this with ONE hook — the
    // waitlist entry whose address matches the new account becomes that
    // account. The registry exports no way to READ back its keys, so the pin
    // is the dispatch: one signup reaches the waitlist table exactly once,
    // with the address lower-cased. A second registration under another key
    // would read it twice; a missing one, never. WHAT the hook does with a row
    // is pinned in tests/unit/lib/app/waitlist/service.test.ts.
    seam: 'lib/app/user-created.ts',
    risk: 'a stray hook would run on every signup on every install; a MISSING one would leave every invited person on the waitlist after they joined',
    assert: async () => {
      __resetUserCreatedHooksForTests();
      expect(initAppUserCreatedHooks()).toBeUndefined();

      const findUnique = vi.mocked(prisma.appWaitlistEntry.findUnique);
      findUnique.mockClear();
      await dispatchUserCreated({
        userId: 'user-1',
        email: 'Ada@Example.com',
        name: 'Ada',
        signupMethod: 'email',
        viaInvitation: true,
        invitation: null,
      });

      expect(findUnique).toHaveBeenCalledTimes(1);
      expect(findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: 'ada@example.com' } })
      );
    },
  },
  {
    seam: 'lib/app/mcp-resources.ts',
    risk: 'a stray handler would expose app data over MCP to every install\u2019s connected clients',
    assert: () => {
      __resetAppMcpResourcesForTests();
      // Both readers trigger the lazy init, so this exercises the REAL seam.
      expect(listAppMcpResourceTypes()).toEqual([]);
      // Core's own scheme, and nothing else.
      expect(listAllowedMcpResourceUriSchemes()).toEqual(['sunrise']);
    },
  },
  {
    seam: 'lib/app/platform-agents.ts',
    // PINNED (Daybreak fills this bridge, Hub t-142): it registers the framework tier's platform
    // agents, then delegates to the reserved `leaf-platform-agents.ts` (row below). What is pinned
    // is that the registry is EXACTLY core's definitions — the same objects, in the same order —
    // followed by the framework's, named by slug. (By slug, not by object: the ESLint boundary
    // forbids this app-shell file importing `@/lib/framework`.)
    risk: 'a stray definition would be materialised as an agent in every org on every install \u2014 and, on a slug core already uses, would replace the prompt of an agent every org runs',
    assert: () => {
      __resetPlatformAgentsForTests();
      // The read triggers the lazy init, so this exercises the REAL file.
      const registered = listPlatformAgents();
      CORE_PLATFORM_AGENTS.forEach((definition, i) => expect(registered[i]).toBe(definition));
      expect(registered.slice(CORE_PLATFORM_AGENTS.length).map((d) => d.slug)).toEqual([
        'eval-judge-framework-rubric',
      ]);
    },
  },
  {
    seam: 'lib/app/leaf-platform-agents.ts',
    risk: 'a stray definition would be materialised as an agent in every org of every Daybreak leaf \u2014 and, on a framework or core slug, would replace an agent every org runs',
    assert: () => {
      __resetPlatformAgentsForTests();
      // The read runs the bridge, framework then leaf. A leaf seam that registered anything would
      // add a slug past the framework's, or replace one: the framework judge's prompt is its own.
      expect(listPlatformAgents().map((d) => d.slug)).toEqual([
        ...CORE_PLATFORM_AGENTS.map((d) => d.slug),
        'eval-judge-framework-rubric',
      ]);
      CORE_PLATFORM_AGENTS.forEach((d) => expect(getPlatformAgent(d.slug)).toBe(d));
      // The framework's judge, as the framework defines it — not a leaf's modified copy.
      expect(getPlatformAgent('eval-judge-framework-rubric')).toMatchObject({
        audience: 'every-org',
        agent: {
          name: 'Framework-Rubric Judge',
          kind: 'judge',
          temperature: 0.2,
          maxTokens: 1000,
          knowledgeAccessMode: 'restricted',
          systemInstructions: expect.stringMatching(/^You are the Framework-Rubric Judge/),
        },
        capabilities: [],
        knowledgeTags: [],
      });
      // And calling the seam directly registers nothing new.
      const before = listPlatformAgents().length;
      initLeafPlatformAgents();
      expect(listPlatformAgents()).toHaveLength(before);
    },
  },
  {
    seam: 'lib/app/provider-credentials.ts',
    risk: 'a stray credential resolver would send every install\u2019s provider calls out on a key that is not the one its rows name',
    assert: async () => {
      resetProviderCredentialResolver();
      // The read triggers the lazy init, so this exercises the REAL file.
      expect(hasProviderCredentialResolver()).toBe(false);
      // And the default is exactly the env var, on the shared identity.
      process.env.SHIPS_EMPTY_TEST_KEY = 'from-env';
      await expect(
        resolveProviderCredential({
          id: 'p1',
          slug: 'p1',
          name: 'P1',
          providerType: 'anthropic',
          apiKeyEnvVar: 'SHIPS_EMPTY_TEST_KEY',
          isLocal: false,
        })
      ).resolves.toEqual({ apiKey: 'from-env', identity: '' });
      delete process.env.SHIPS_EMPTY_TEST_KEY;
    },
  },
  {
    seam: 'lib/app/evaluations.ts',
    risk: 'a stray grader would appear in every install\u2019s metric picker \u2014 and, on a slug core already uses, would silently rescore every run; a stray case hook would run setup and observe around every eval case of that agent',
    assert: () => {
      // The registry module is driven directly, so core's barrel has not
      // side-effect-registered anything: whatever listGraders() returns here
      // came from the seam. The read triggers the lazy init, so this exercises
      // the REAL file.
      __resetGraderRegistryForTests();
      expect(listGraders()).toEqual([]);
      // The file's second init, initAppEvalCaseHooks(), the same way.
      __resetEvalCaseHooksForTests();
      expect(registeredEvalCaseHookAgents()).toEqual([]);
    },
  },
  {
    seam: 'lib/app/account-sections.ts',
    risk: 'a stray section would appear on every install\u2019s /profile and /settings',
    assert: () => {
      __resetAccountSectionRegistryForTests();
      // The read triggers the lazy init, so this exercises the REAL seam.
      for (const surface of ACCOUNT_SURFACES) {
        expect(getRegisteredAccountSections(surface)).toEqual([]);
      }
    },
  },
  {
    seam: 'lib/app/admin-tier.ts',
    risk: 'a stray pattern would open that admin page to every org OWNER/ADMIN on every install — the page only, since its API routes declare their own tier, but a page core meant for platform admins alone; a stray closeCoreOrgTierSection() would shut orchestration to every org admin on every install',
    assert: () => {
      __resetAppOrgTierAdminPagesForTests();
      // No named tier (t-999): a stray one would open every fork route that
      // declares its name to whoever its holds() admits, on every install.
      expect(namedAdminTiers()).toEqual([]);
      // The read triggers the lazy init, so this exercises the REAL seam.
      expect(getAppOrgTierAdminPages()).toEqual([]);
      // …and the roster the layout reads and hands the gate is exactly core's.
      expect(orgTierAdminPages()).toEqual(ORG_TIER_ADMIN_PAGES);
      expect(adminPageTier('/admin/users', orgTierAdminPages())).toBeNull();
      // …and it closes none of core's sections (t-929), so the routes keep
      // the tier they declare.
      expect(closedCoreOrgTierSections()).toEqual([]);
    },
  },
  {
    seam: 'lib/app/admin-tier-routes.ts',
    risk: "a stray entry would let a route declaring tier 'org' pass the roster test without core's list naming it — it opens nothing by itself, but the opening would no longer show in the diff a reviewer reads",
    assert: () => expect(APP_ORG_TIER_ADMIN_ROUTES).toEqual([]),
  },
  {
    seam: 'lib/app/admin-landing.ts',
    risk: 'a stray route would send every org OWNER/ADMIN on every install somewhere other than their orchestration dashboard when they open the console',
    assert: () => {
      expect(appOrgAdminLandingRoute).toBeNull();
      // …and /admin sends an org admin exactly where it did before the seam.
      expect(orgAdminLanding()).toBe('/admin/orchestration');
    },
  },
  {
    seam: 'lib/app/api-key-scopes.ts',
    risk: 'a stray scope would be mintable on every install \u2014 and a name colliding with a core scope would change what an existing key satisfies',
    assert: () => {
      expect(APP_API_KEY_SCOPES).toEqual([]);
      // …and the union it feeds is exactly core, by value not just by length.
      expect(listValidApiKeyScopes()).toEqual([...CORE_API_KEY_SCOPES]);
    },
  },
  {
    seam: 'lib/app/reserved-tiers.ts',
    // PINNED (Lelanea is a LEAF on Daybreak, which is itself a framework-layer
    // fork of Sunrise), so this checkout occupies tiers at both levels:
    // `lib/framework` + `.context/framework` are Daybreak's, inherited full of
    // its code and docs; `.context/app` is ours.
    //
    // `components/app` joined the list in §02 t-4, with the first component to
    // land there (`components/app/content/authored-document.tsx`). It could not
    // be declared before that: this row fails a tier declared but left empty.
    //
    // Pinned exactly, not loosened to a `toContain`: the value of this row is
    // that the tiers we have NOT filled keep guarding. `components/framework` is
    // the one still free, and it is Daybreak's — an entry for it appearing here
    // would mean we had occupied a tier we do not own.
    risk: 'a stray entry would switch OFF the guard that keeps a reserved tier empty — for Lelanea that means silently permitting core or Daybreak to occupy leaf surface, and permitting us to occupy a tier we do not own',
    assert: () =>
      expect(occupiedTiers).toEqual([
        'lib/framework',
        '.context/framework',
        '.context/app',
        'components/app',
      ]),
  },
  {
    seam: 'lib/app/own-modules.ts',
    risk: 'a stray entry would exempt a lib/app/ entry from the version contract, the fork guide and this table on every install, so a real seam could ship with no breaking-change announcement',
    // Not pinned to []: a leaf fork that declares its modules would otherwise
    // edit this row, in a Sunrise file, which is the cost #847 removes. What
    // it asserts still fails on a stray upstream entry, because every seam
    // Sunrise ships has a row here or in UNASSERTED_SEAMS, and an entry with
    // a row is refused. Upstream, that leaves no declarable entry at all.
    assert: () =>
      expect(
        ownModuleProblems(appOwnModules, scaffoldsOnDisk(), {
          SEAM_DEFAULTS: SEAM_DEFAULTS.map((s) => s.seam),
          UNASSERTED_SEAMS: [...UNASSERTED_SEAMS],
        }),
        'lib/app/own-modules.ts declares entries that cannot be honoured (see each message)'
      ).toEqual([]),
  },
  {
    seam: 'lib/app/capability-seed-pairs.ts',
    risk: 'a stray pair fails the capability parity test on every install (for a slug no seed writes it is a pair nothing wrote, for a slug core already pairs a duplicate), and a stray unchecked seed switches the parity checks off for that seed',
    // PINNED (Daybreak fills this bridge, Sunrise #1013): its one entry is the framework boot
    // seed, which reconciles through the app client (lib/framework/capabilities/seed-parity.ts
    // says why). Anything else here would switch the parity checks off for another seed.
    // LELANEA — pinned, not deleted (`HB2`): the bridge spreads ours from
    // `leaf-capability-seed-pairs.ts` (row below) beside the framework's entry.
    assert: () => {
      expect(APP_CAPABILITY_PAIRS).toEqual([...LEAF_CAPABILITY_PAIRS]);
      expect(Object.keys(APP_UNCHECKED_SEEDS)).toEqual([
        ...Object.keys(LEAF_UNCHECKED_SEEDS),
        '_framework/000-framework-boot.ts',
      ]);
    },
  },
  {
    seam: 'lib/app/leaf-capability-seed-pairs.ts',
    risk: 'a stray pair fails the capability parity test on every Daybreak leaf, and a stray unchecked seed switches the parity checks off for that seed',
    // PINNED, not deleted (`HB2`). The Daybreak 0.9.0 sync (t-174) moved our
    // four seeded capabilities here from a divergence in the parity test, and
    // named the eight seeds of ours the strict mock cannot run. Each of those
    // writes no capability; a ninth, or one that does, fails here.
    assert: () => {
      expect(LEAF_CAPABILITY_PAIRS.map((pair) => pair.slug)).toEqual([
        'suggest_resource',
        'set_register',
        'search_person_memory',
        'set_leaning',
      ]);
      expect(Object.keys(LEAF_UNCHECKED_SEEDS)).toEqual([
        'app-lelanea/001-journey-map.ts',
        'app-lelanea/005-agent-models.ts',
        'app-lelanea/006-agent-seats.ts',
        'app-lelanea/007-agent-reachable.ts',
        'app-lelanea/011-slot-taxonomy.ts',
        'app-lelanea/013-agent-slot-tools.ts',
        'app-lelanea/020-knowledge-mirror.ts',
        'app-lelanea/026-synopsis-seat.ts',
      ]);
    },
  },
  {
    seam: 'lib/app/brand.ts',
    risk: 'a stray value would rebrand every install — page titles, both footers’ copyright line, the root meta description and every transactional email — and the legal-entity field is a legal-attribution surface, not a cosmetic one',
    // `importActual`, NOT a plain import: tests/setup.ts pins this seam to null
    // for the whole suite so that no core test reads a fork's brand. Importing
    // it normally here would therefore assert the MOCK ships null, which is true
    // by construction and would keep passing in a fork that had filled the real
    // file — turning the one row that tells a fork to pin its value into a row
    // that can never fail.
    // PINNED TO THE RESOLVED IDENTITY, WHICH IN THIS LEAF IS OURS.
    //
    // Note this is a row for a seam we did NOT fill — `brand.ts` is Daybreak's
    // bridge and we leave it alone. It changed answer because filling
    // `leaf-brand.ts` (row below) is precisely what the bridge reads: it resolves
    // `leafBrandName ?? 'Daybreak'`, so a leaf that sets its name correctly makes
    // this row report the leaf's name. That is the override working, not a
    // regression — the upstream row's own comment anticipates the override and
    // pins Daybreak's value anyway, so it fails for any leaf that actually does it.
    //
    // Worth knowing on a sync: `building-on-daybreak.md` names TWO tests a leaf
    // must adjust and this row is a third, reached second-hand. If a future
    // Daybreak release changes its own fallbacks, this row keeps passing (we
    // override all three), which is correct — we would only notice, and only
    // need to care, if we cleared a value back to `null`.
    assert: async () => {
      const seam = await vi.importActual<typeof import('@/lib/app/brand')>('@/lib/app/brand');
      expect(seam.appBrandName).toBe('Lelanea');
      expect(seam.appBrandLegalName).toBe('All Too Human Ltd');
      expect(seam.appBrandDescription).toBe(
        'Lelanea — an application built on the Daybreak framework.'
      );
    },
  },
  {
    seam: 'lib/app/leaf-brand.ts',
    risk: 'a stray value would rebrand every surface — page titles, both footers’ copyright line, the root meta description and every transactional email — and the legal-entity field is a legal-attribution surface, not a cosmetic one',
    // FILLED BY THIS LEAF. Upstream this row asserts all three are `null`,
    // because in Daybreak the seam is reserved-empty for its forks. Lelanea IS
    // that fork, so the row is PINNED to our values rather than deleted:
    // deleting it would switch the guard off for the one seam most likely to be
    // edited by accident, and the risk line above is why that matters — this is
    // where a wrong string becomes a wrong copyright notice in production.
    //
    // `.context/framework/building-on-daybreak.md` ("Two tests you are expected
    // to adjust") calls for exactly this: change the row, keep the file, so
    // every seam still left empty keeps its protection.
    //
    // Update these three literals whenever `lib/app/leaf-brand.ts` changes —
    // that coupling is the point, not an annoyance. A rebrand should have to be
    // stated twice.
    //
    // `importActual` for the same reason the row above uses it: tests/setup.ts
    // pins the brand seam for the whole suite, and asserting against the mock
    // would be true by construction.
    assert: async () => {
      const seam =
        await vi.importActual<typeof import('@/lib/app/leaf-brand')>('@/lib/app/leaf-brand');
      expect(seam.leafBrandName).toBe('Lelanea');
      expect(seam.leafBrandLegalName).toBe('All Too Human Ltd');
      expect(seam.leafBrandDescription).toBe(
        'Lelanea — an application built on the Daybreak framework.'
      );
    },
  },
  {
    seam: 'lib/app/csp.ts',
    risk: 'a stray origin would widen the iframe, script, connect or media policy on every install — a script origin runs third-party code with the app’s privileges',
    // PINNED, not deleted (`HB2`). §14 t-119 fills `appFrameSrc` with ONE
    // origin: the privacy-enhanced YouTube player the resources drawer's video
    // lightbox embeds. Script and connect ship empty. Media is
    // `lib/app/content/audio-hosts.ts`'s AUDIO_MEDIA_ORIGINS, empty until an
    // audio host is chosen: adding one there fails this row, so re-pin it here
    // with that origin, never delete the assertion. These values
    // are spliced straight into a response header, so anything beyond that one
    // origin is a security change, not a cosmetic one.
    assert: () => {
      expect(appFrameSrc).toEqual(['https://www.youtube-nocookie.com']);
      expect(appScriptSrc).toEqual([]);
      expect(appConnectSrc).toEqual([]);
      expect(appMediaSrc).toEqual([]);
    },
  },
  {
    seam: 'lib/app/frame-ancestors.ts',
    risk: 'a stray answer would let the named sites frame pages on every install — the clickjacking protection every response carries, switched off',
    assert: async () => {
      for (const url of ['https://app.example.com/', 'https://app.example.com/embed/widget-1']) {
        expect(await resolveAppFrameAncestors(new Request(url))).toEqual([]);
      }
    },
  },
  {
    seam: 'lib/app/frameable-paths.json',
    risk: 'a stray prefix would take those paths out of next.config.js’s blanket X-Frame-Options: DENY on every install, leaving the proxy as their only framing header',
    assert: () => expect(appFrameablePaths).toEqual([]),
  },
  {
    // PINNED (Daybreak fills this bridge). Upstream ships all three lists empty
    // and asserts exactly that; Daybreak declares the FRAMEWORK tier's entries
    // here and spreads the reserved leaf lists after them, so "registers
    // nothing" is not this checkout's contract — "registers the framework's
    // entries, and nothing else" is. The third list (ownerless-surface
    // exceptions, Sunrise 0.12.0) carries the framework's five by-design reads —
    // the evaluation family (scoped by surface, not owner), the module
    // workflow-binding dispatcher, and the framework's Art. 15 manifest.
    //
    // Pinned by VALUE rather than by length, because the risk below is about
    // WHICH path is exempted, and a count cannot see a pattern that changed.
    // A leaf filling `leaf-ci.ts` will break this row as well as its own — the
    // bridge-above-the-leaf-seam gap in #234, of which this is the fourth
    // instance. Pin the leaf's additions here when that happens; do not delete
    // the row.
    seam: 'lib/app/ci.ts',
    risk: 'a stray coverage exclusion would switch the per-file 80% floor OFF for that path on every install, a stray always-run entry would make every scoped run load a test whose file the install may not even have, and a stray ownerless-surface exception would let a route read rows nobody owns without the policy being asked — the first silences a gate, the second breaks the gate that replaced it, the third exempts a file from the authorization seam',
    assert: () => {
      expect(appCoverageExclusions.map((entry) => entry.pattern)).toEqual([
        'scripts/boundary/check.ts',
        'scripts/release/changelog-check.ts',
        // LELANEA's one, spread after them from `leaf-ci.ts` (§10 t-64) —
        // pinned here too, so the spread cannot be dropped unnoticed.
        'scripts/app/smoke-!(*-assertions).ts',
      ]);
      expect(appAlwaysRunTests.map((entry) => entry.path)).toEqual([
        // Daybreak's two, declared in the bridge itself.
        'tests/unit/prisma/framework-boot-seed.test.ts',
        'tests/unit/scripts/release/changelog-structure.test.ts',
        // LELANEA's own, spread after them from `leaf-ci.ts`. Pinned here as
        // well as on the row below because this row is what proves the bridge
        // actually REACHES the leaf seam — the leaf row alone would still pass
        // if the spread were dropped, and every scoped run would then silently
        // stop loading them.
        'tests/unit/components/app/ui/tokens-only.test.ts',
        'tests/unit/app/public/authored-provenance.test.ts',
        'tests/unit/context/app-docs-paths.test.ts',
        'tests/unit/app/shell-not-found-streaming.test.ts',
        'tests/unit/components/app/shell/chrome.test.tsx',
        // t-210 — keeps the retired lotus archived: a tree scan.
        'tests/unit/components/app/deprecated/archive.test.ts',
        'tests/unit/lib/app/voice/upload-scope.test.ts',
        // f-slots t-70 — pins `SLOT_DEFINITION_FIELDS` against `app.prisma`,
        // which no module graph reaches.
        'tests/unit/lib/app/slots/taxonomy-store.test.ts',
        // The resource vocabulary guard (24 Sept 2026) — a tree scan.
        'tests/unit/lib/app/resource-vocabulary.test.ts',
        // t-207 — members never meet "Onboarding", a tree scan.
        'tests/unit/components/app/member-words.test.ts',
        // f-onboarding t-101 — definitions.ts stays out of the database, an
        // import-graph walk off disk.
        'tests/unit/lib/app/modules/client-safe.test.ts',
        'tests/unit/lib/app/org-id-check-roster.test.ts',
        'tests/unit/lib/app/memory/index-boundary.test.ts',
        // t-159 — every app route is gated or exempt with a reason, a tree scan.
        'tests/unit/app/api/v1/app/gate-coverage.test.ts',
      ]);
      expect(appOwnerlessSurfaceExceptions.map((entry) => entry.path)).toEqual([
        'lib/framework/facilitation/evaluation/conversation.ts',
        'lib/framework/facilitation/evaluation/recent-conversations.ts',
        'lib/framework/facilitation/evaluation/turns.ts',
        'lib/framework/modules/workflow-bindings/dispatch.ts',
        'lib/framework/privacy/export-sources.ts',
        // LELANEA's own, spread after them from `leaf-ci.ts` — pinned here too,
        // for the same reason as the always-run tests above (§08 t-54, t-56;
        // f-onboarding t-122; f-memory t-127, t-128, t-129, t-130).
        'lib/app/agent/turn-record.ts',
        'lib/app/agent/metering.ts',
        'lib/app/conversation/opening.ts',
        // f-recap t-142: the member's own words, quoted back in the recap.
        'lib/app/conversation/recap.ts',
        // f-journey-record t-146: the member's own words, sent to the synopsis seat.
        'lib/app/journey-record/synopsis/material.ts',
        'lib/app/memory/delete-turns.ts',
        'lib/app/memory/delete-conversation.ts',
        'lib/app/memory/memory-index.ts',
        'lib/app/memory/stored-results.ts',
        // f-leanings t-137: the previous reply's trace, for the proposal guard.
        'lib/app/voice/leaning-proposals.ts',
      ]);
      // Every entry is a settled design, not a gap awaiting a fix.
      expect(appOwnerlessSurfaceExceptions.map((entry) => entry.disposition)).toEqual(
        Array<'by-design'>(15).fill('by-design')
      );
    },
  },
  {
    // Daybreak's reserved leaf CI seam — the one a LEAF fills. Daybreak keeps it
    // empty, which is the whole reason the bridge above exists: Sunrise's seam is
    // built for two tiers, and filling `ci.ts` directly would put Daybreak's
    // entries in the file a leaf is invited to edit.
    seam: 'lib/app/leaf-ci.ts',
    risk: "a value here is Daybreak occupying the surface it reserves for a leaf, so the leaf's own entries would collide with it on every upgrade — the conflict Sunrise #759 removed one tier up, re-created one tier down",
    // PINNED (Lelanea fills this seam) — `HB2`. Daybreak keeps it empty; we do
    // not. Pinned by value rather than deleted, so a SECOND entry on any of the
    // three lists still fails here: a stray coverage exclusion would switch the
    // per-file 80% floor off for that path and nothing else would notice; the
    // one we carry (§10 t-64) is the leaf's smoke harnesses, the tier Sunrise
    // excludes the same way. The ownerless-surface list is filled too (§08
    // t-54, t-56), so a second exemption from the authorization seam still
    // fails here.
    assert: () => {
      expect(leafCoverageExclusions.map((entry) => entry.pattern)).toEqual([
        'scripts/app/smoke-!(*-assertions).ts',
      ]);
      expect(leafAlwaysRunTests.map((entry) => entry.path)).toEqual([
        'tests/unit/components/app/ui/tokens-only.test.ts',
        'tests/unit/app/public/authored-provenance.test.ts',
        'tests/unit/context/app-docs-paths.test.ts',
        'tests/unit/app/shell-not-found-streaming.test.ts',
        'tests/unit/components/app/shell/chrome.test.tsx',
        // t-210 — keeps the retired lotus archived: a tree scan.
        'tests/unit/components/app/deprecated/archive.test.ts',
        'tests/unit/lib/app/voice/upload-scope.test.ts',
        'tests/unit/lib/app/slots/taxonomy-store.test.ts',
        'tests/unit/lib/app/resource-vocabulary.test.ts',
        // t-207 — members never meet "Onboarding", a tree scan.
        'tests/unit/components/app/member-words.test.ts',
        'tests/unit/lib/app/modules/client-safe.test.ts',
        'tests/unit/lib/app/org-id-check-roster.test.ts',
        'tests/unit/lib/app/memory/index-boundary.test.ts',
        // t-159 — every app route is gated or exempt with a reason, a tree scan.
        'tests/unit/app/api/v1/app/gate-coverage.test.ts',
      ]);
      // §08 t-54 — the turn record's two owner-scoped message reads, by design.
      // §08 t-56 — the meter's seat-only conversation join, by design.
      // t-122 — whether the member has spoken on the facilitator seat, by design.
      // t-127 — deleting the member's own exchanges, owner-scoped, by design.
      // t-129 — indexing and searching the member's own words, owner-scoped, by design.
      // t-130 — clearing the member's own stored search results, owner-scoped, by design.
      expect(
        leafOwnerlessSurfaceExceptions.map((entry) => [entry.path, entry.disposition])
      ).toEqual([
        ['lib/app/agent/turn-record.ts', 'by-design'],
        ['lib/app/agent/metering.ts', 'by-design'],
        ['lib/app/conversation/opening.ts', 'by-design'],
        ['lib/app/conversation/recap.ts', 'by-design'],
        ['lib/app/journey-record/synopsis/material.ts', 'by-design'],
        ['lib/app/memory/delete-turns.ts', 'by-design'],
        ['lib/app/memory/delete-conversation.ts', 'by-design'],
        ['lib/app/memory/memory-index.ts', 'by-design'],
        ['lib/app/memory/stored-results.ts', 'by-design'],
        ['lib/app/voice/leaning-proposals.ts', 'by-design'],
      ]);
    },
  },
];

afterEach(() => {
  __resetNavRegistryForTests();
  __resetAccountSectionRegistryForTests();
  __resetAppOrgTierAdminPagesForTests();
  __resetAuthorizationPolicyForTests();
});

describe('lib/app/ seams ship empty', () => {
  it.each(SEAM_DEFAULTS)('$seam registers nothing by default', async ({ assert }) => {
    await assert();
  });

  // The guards that judge a fork's REAL seam read it past the pin, and only
  // they may (#1125, #1139). tests/setup.ts defines the pins, so it reads the
  // real module too: the brand pin derives its keys from it.
  const ROSTER = path.join('tests', 'unit', 'scripts', 'ci', 'admin-tier-roster.test.ts');
  const STALE = path.join('tests', 'unit', 'lib', 'privacy', 'stale-writers.test.ts');
  it.each([
    ['brand', 'brand', []],
    ['emails', 'email-override', []],
    ['waitlist-config', 'waitlist-config', []],
    ['llm-providers', 'provider-eligibility', []],
    ['admin-tier', 'org-tier admin', [ROSTER]],
    ['user-created', 'user-created', []],
    ['erasure', 'erasure', [STALE]],
  ])('nothing but its readers escapes the suite-wide %s-seam pin', (seam, label, readers) => {
    // tests/setup.ts mocks `@/lib/app/brand` to null for EVERY test file, so
    // that no core test can read a fork's brand and fail for a reason the fork
    // cannot fix (#660/#661). That guarantee holds across all ~1095 test files
    // by construction, but only while nothing escapes the mock.
    //
    // `vi.importActual` is legitimate here: it is what makes the brand row
    // above assert the REAL scaffold rather than the mock, which is what keeps
    // "seams ship empty" able to fail in a fork. Elsewhere, only a guard that
    // judges a fork's real seam may read past its pin, and it is listed.
    //
    // `vi.doUnmock` is never right. It REMOVES the pin instead of restoring it,
    // so every later case in that file sees the real seam. That is not
    // hypothetical: it shipped twice during this change — once in this suite's
    // own brand tests (13 cases failed against a filled seam) and once in
    // layout-metadata, where it was invisible only because every remaining case
    // happened to re-stub first. To go back to the null default mid-file,
    // re-`doMock` it; do not unmock it.
    //
    // Matched by REGEX over vitest's whole unmocking surface, not by two string
    // literals. The literal version missed `vi.unmock` — a third escape route —
    // and was also defeated by double quotes or a line-wrapped call. That is the
    // enumerating-guard failure mode this repo keeps meeting: it fails one
    // instance per round. vitest exposes exactly `unmock` and `doUnmock` for
    // removing a mock, so anchoring on `(?:do)?unmock` is exhaustive over the API
    // rather than over the spellings someone happened to think of.
    // The emails pin (#895) is the same shape and the same hazard, and so are
    // the later pins, so every seam setup.ts pins shares the guard.
    //
    // A `vi.mock(seam, (importOriginal) => importOriginal())` restores the real
    // seam just as `importActual` does, so it is matched too. Only the files
    // listed as a seam's readers may do either, and the seam's own test: a fork
    // that fills `lib/app/erasure.ts` tests its hook in
    // `tests/unit/lib/app/erasure.test.ts` (or `erasure.<aspect>.test.ts`), and
    // that file has to read the real seam. Sunrise ships none for these seams.
    const ownTest = new RegExp(
      '^' +
        path.join('tests', 'unit', 'lib', 'app', seam).replaceAll('\\', '\\\\') +
        String.raw`(\.[\w-]+)?\.test\.tsx?$`
    );
    const seamPath = String.raw`['"\`]@/lib/app/` + seam + String.raw`['"\`]`;
    const unmockRe = new RegExp(String.raw`\bvi\s*\.\s*(?:do)?[Uu]nmock\s*\(\s*` + seamPath);
    const actualRe = new RegExp(String.raw`importActual[\s\S]{0,80}?` + seamPath);
    const restoreRe = new RegExp(
      String.raw`\bvi\s*\.\s*(?:do)?[Mm]ock\s*\(\s*` +
        seamPath +
        String.raw`[\s\S]{0,120}?importOriginal`
    );
    const mayRead = new Set([THIS_FILE, SETUP_FILE, ...readers]);

    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.tsx?$/.test(entry.name)) continue;
        const src = readFileSync(full, 'utf8');
        const rel = path.relative(process.cwd(), full);
        if (unmockRe.test(src)) {
          offenders.push(`${rel}: unmocks the pin instead of restoring it`);
        }
        if (
          (actualRe.test(src) || restoreRe.test(src)) &&
          !mayRead.has(rel) &&
          !ownTest.test(rel)
        ) {
          offenders.push(`${rel}: reads the real seam past the pin`);
        }
      }
    };
    walk(path.join(process.cwd(), 'tests'));

    expect(
      offenders,
      `These test files escape the ${label}-seam pin in tests/setup.ts. A fork that ` +
        `fills lib/app/${seam}.ts would see its own values here and fail a core test ` +
        'it cannot fix — the exact class #660 is about. Re-doMock the pinned values ' +
        'instead of unmocking, and leave reading the real seam to the guards that judge it.'
    ).toEqual([]);
  });

  it('has a row for every seam file in lib/app/', () => {
    // Drift guard: adding a `lib/app/*` seam without adding a row above would
    // leave it silently unprotected. Reads the directory rather than trusting
    // the table to be complete, through the classifier the VERSIONING.md guard
    // uses (#734): a nested `lib/app/<name>/` seam is owed a row keyed
    // `lib/app/<name>/`, and a file of any extension is owed one too.
    const onDisk = scaffoldsOnDisk();

    // A leaf fork's own modules (lib/app/own-modules.ts) are not seams and owe
    // no row (#847).
    const covered = new Set(SEAM_DEFAULTS.map((s) => s.seam));
    const missing = unlistedSeams([...covered, ...UNASSERTED_SEAMS]);
    const stale = [...covered].filter((f) => !onDisk.includes(f));

    expect(missing, 'lib/app/ seam with no row in SEAM_DEFAULTS').toEqual([]);
    expect(stale, 'SEAM_DEFAULTS row for a file that no longer exists').toEqual([]);
  });
});
