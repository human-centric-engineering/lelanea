/**
 * Leaf-app admin-nav registration — Lelanea's own sidebar section.
 *
 * A leaf app (a fork of Daybreak) fills `initLeafAdminNav()` with its own
 * `registerNavSection()` calls to add admin sidebar sections — the client-nav
 * counterpart of the `lib/app/leaf-bootstrap.ts` boot hook. Daybreak ships it
 * empty: this is the leaf's nav seam, reserved so a leaf's sections merge
 * cleanly on upgrade.
 *
 * Called (synchronously) by `lib/app/admin-nav.ts`'s `initAppNav()` after the
 * framework section is registered. Keep it SYNC + client-safe — nav
 * registration is read during the sidebar's render, so it cannot be async (see
 * `lib/admin-nav/registry.ts`).
 *
 * ## Why this file is the one that makes the waitlist real
 *
 * §03 t-7 shipped the write — a visitor can join, and the row carries what they
 * said. Nothing read it back, and a row nobody can see is indistinguishable
 * from a row that was never written (`HB9`), including to whoever just wrote
 * it. The section below is the entry point to the surface that closes that:
 * `/admin/app/waitlist`, behind the admin layout's own role check.
 *
 * ## And the second item, for the same reason
 *
 * §05 t-25 records what each uploaded document is FOR — quotable knowledge, or
 * voice-only material the agent may imitate but never quote. That designation is
 * written as tags and a note, and it decides what `search_knowledge_base` can
 * reach; an operator with no way to SEE it has no way to tell a document nobody
 * has designated (which reaches nothing) from one designated as knowledge (which
 * reaches everything). `/admin/app/knowledge` is that surface.
 *
 * **"Training material", not "Her material".** The label names what an operator
 * is looking at — the corpus the agent is trained on — rather than whose it is,
 * which the section heading above it already says.
 *
 * ## And the third, because a prose edit has no compiler

 * §05 t-28 runs a fixed set of questions through the agent's assembled prompt AND
 * through a model carrying no fingerprint, so a change to the voice core can be
 * heard before it ships. Without a surface the two runs are rows in a table
 * nobody opens — `/admin/app/voice` is where they are read side by side.
 *
 * ## And the fourth, because a number that needs a deploy is the wrong shape
 *
 * §08 t-53 stores the agent's two deadlines and the monthly spending ceilings,
 * default and per person, as settings rather than constants — the owner's ruling
 * was that all of them be changeable as real use teaches what they should be.
 * `/admin/app/agent` is where.
 *
 * ## And the fifth and sixth, because a taxonomy nobody can see is not data
 *
 * f-safety t-63 put the crisis helplines behind a surface for the reason above.
 * f-slots t-71 does the same for the taxonomy: t-70 made what the app tries to
 * learn about a person into rows an admin owns rather than constants in a
 * deploy, and until this link existed the only way to change one was a
 * migration. `/admin/app/slots` is where a slot is added, reworded, retired and
 * read back through every version it has had.
 *
 * ## And the seventh, because every conversation is pure cost
 *
 * With no revenue, what the app costs to run is the number that sets prices
 * later (§7.2). §08 t-56 built the admin meter read and nothing read it;
 * Sunrise's own costs page is per agent and per model, and with one agent it
 * cannot say which person is running away. f-budget t-97 is that surface:
 * `/admin/app/cost`, who and what spent this month, down to a single turn. Its
 * own page rather than a tab on "Deadlines & budgets" (owner, 22 Sept 2026):
 * that page is settings you write; this is a reading you interrogate.
 *
 * ## And the eighth, because a re-seed is not an edit path
 *
 * f-content-seeds moved her documents, the journey's text, the discovery
 * questions and the resources into the database, seeded once and never
 * overwritten, so an edit survives every later seed. That leaves no way to
 * change them at all without a surface: `/admin/app/content` (t-91) is where
 * they are edited, exported and imported.
 *
 * ## And the ninth, because a page is not a list of passages
 *
 * f-page-editor gives each page and email its own words, and `/admin/app/pages`
 * (t-200) is where they are typed on the page itself, reviewed and published.
 * It sits before Content, which holds the longer pieces.
 *
 * ## The section title is "Lelanea", and it is load-bearing
 *
 * The registry keys sections by `title` and dedupes on it, so the title must not
 * collide with a core section ("Overview", "Management", "AI Orchestration",
 * "System") or with Daybreak's ("Framework") — a collision yields two siblings
 * sharing a React key rather than one merged section. Ours is the product name
 * for the same reason the nav reads that way everywhere else: an operator
 * looking at this sidebar is reading three tiers at once, and the tier a link
 * belongs to is the first thing worth knowing.
 *
 * Pinned in `tests/unit/lib/app/defaults.test.ts` — both here (one section, and
 * the exact list of hrefs in this order) and on the `lib/app/admin-nav.ts`
 * bridge, which registers two sections rather than one (`HB2`: pin the new
 * value, never delete the row). The pin is the live count; this docblock does
 * not restate it, because it drifted the moment an item was added.
 */

import {
  AudioLines,
  BookOpenText,
  ClipboardList,
  Coins,
  Gauge,
  LifeBuoy,
  Library,
  ListTree,
  PanelsTopLeft,
} from 'lucide-react';
import { registerNavSection } from '@/lib/admin-nav/registry';
import { WAITLIST_ADMIN_PAGE } from '@/lib/app/waitlist/endpoint';
import { DESIGNATION_ADMIN_PAGE, VOICE_COMPARISON_PAGE } from '@/lib/app/voice/endpoint';
import { AGENT_SETTINGS_PAGE, COST_ADMIN_PAGE } from '@/lib/app/agent/endpoint';
import { CRISIS_RESOURCES_PAGE } from '@/lib/app/safety/endpoint';
import { SLOT_DEFINITIONS_PAGE } from '@/lib/app/slots/endpoint';
import { CONTENT_ADMIN_PAGE } from '@/lib/app/content/admin/endpoint';
import { PAGES_ADMIN_PAGE } from '@/lib/app/content/admin/pages-endpoint';

export function initLeafAdminNav(): void {
  registerNavSection({
    title: 'Lelanea',
    items: [
      {
        href: WAITLIST_ADMIN_PAGE,
        label: 'Waitlist',
        icon: ClipboardList,
        description: 'Who asked to be told when a place opens, and what they said',
      },
      {
        href: DESIGNATION_ADMIN_PAGE,
        label: 'Training material',
        icon: Library,
        description: 'What each document is for, and whether the agent may quote it',
      },
      {
        href: VOICE_COMPARISON_PAGE,
        label: 'Voice',
        icon: AudioLines,
        description: 'The assembled voice against a bare model, over the same fixed questions',
      },
      {
        href: AGENT_SETTINGS_PAGE,
        label: 'Deadlines & budgets',
        icon: Gauge,
        description: 'How long the AI may take to answer, and what each person may spend a month',
      },
      {
        href: COST_ADMIN_PAGE,
        label: 'Cost',
        icon: Coins,
        description: 'What this month has cost, and which people and conversations spent it',
      },
      {
        href: CRISIS_RESOURCES_PAGE,
        label: 'Crisis helplines',
        icon: LifeBuoy,
        description:
          'Who someone in danger is pointed to, by country, and whether it is signed off',
      },
      {
        href: SLOT_DEFINITIONS_PAGE,
        label: 'What the AI asks about',
        icon: ListTree,
        description:
          'The data slots the AI tries to fill in about a person, and every past version of each',
      },
      {
        href: PAGES_ADMIN_PAGE,
        label: 'Pages',
        icon: PanelsTopLeft,
        description: 'The words on each page, App screen and email, edited where they appear',
      },
      {
        href: CONTENT_ADMIN_PAGE,
        label: 'Content',
        icon: BookOpenText,
        description:
          'Her documents, the journey text, the discovery questions and the resources, edited without a deploy',
      },
    ],
  });
}
