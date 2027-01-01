/**
 * Unit Tests: `app/brand-theme.css` — the fork-owned per-surface palette
 *
 * These assert the properties the stylesheet has to hold that a screenshot
 * cannot tell you about, because each one fails SILENTLY: the page still
 * renders, it is just wrong somewhere nobody looks.
 *
 *  1. **Unlayered.** Tailwind 4 emits its `@theme` tokens inside a layer and
 *     `globals.css` puts the `.dark` overrides in `@layer base`. Unlayered beats
 *     layered whatever the specificity — that is the ONLY reason our values win.
 *     Wrap any of this in `@layer` and the whole file quietly stops applying.
 *
 *  2. **Nothing escapes the consumer surface.** A `:root` scope, or a rule that
 *     forgot its `[data-surface='consumer']` prefix, repaints `/admin` too. That
 *     shows up as an admin screenshot diff long after the change that caused it.
 *
 *  3. **Every dark token has a light twin.** The light block also matches in
 *     dark mode (`[data-surface='consumer']` matches `<html class="dark">`), so
 *     the dark block only restates what CHANGES. The failure mode is the reverse
 *     of the obvious one: a token declared only under `.dark` has no light value
 *     at all, and light mode falls through to Sunrise's blue.
 *
 *  4. **Text clears 4.5:1 over the light.** In the prism (t-177) the page is
 *     lit and its grounds are glass, so there is no single ground colour to
 *     measure against. Every ratio below is the WORST over the lit ground the
 *     stylesheet describes — each glow, the fold, each edge of a ray, the spark,
 *     the veil on and off — with the glass token composited over it. The values
 *     are MEASURED from the stylesheet rather than restated here, so editing a
 *     token to something that fails is caught by this test and not by a user.
 *     The method is `.context/app/brand-theme.md` § "Contrast over the light".
 *
 * The stylesheet is parsed rather than imported: Vitest does not run PostCSS
 * over it, and what we want to assert is the authored source anyway.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  contrastRatio,
  customProperties,
  flattenOver,
  INKS,
  litGrounds as litGroundsOf,
  MARKS,
  paintedAs as paintedAsOf,
  type PaletteName,
  parseRules,
  resolveRootTokens,
  rgbaParts,
  type Rule,
  SHELL_GROUNDS,
  SHELL_VEIL,
  stripCssComments,
  token,
  worstContrast,
  worstContrastOn,
} from '@/tests/helpers/app/prism-light';
import shipped from '@/tests/fixtures/app/prism-palette.json';

const SOURCE = readFileSync(path.join(process.cwd(), 'app', 'brand-theme.css'), 'utf8');

/**
 * Comments are stripped FIRST and this matters more than it looks: the file's
 * own header documents the `@layer` ban and quotes `.dark` selectors, so every
 * assertion below would read its own documentation as code.
 */
const CSS = stripCssComments(SOURCE);

const LIGHT_SCOPE = "[data-surface='consumer']";
const DARK_SCOPE = "[data-surface='consumer'].dark";

/**
 * The compound selectors of a selector list: split on the TOP-LEVEL commas
 * only. `:is(p, h1)` is one compound with commas inside it, and a plain split
 * would read `h1)` as a selector that escaped the consumer scope.
 */
function compounds(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of selector) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  out.push(current.trim());
  return out.filter((compound) => compound.length > 0);
}

const RULES = parseRules(CSS);

const squash = (css: string) => css.trim().replace(/\s+/g, ' ');

function ruleFor(selector: string): Rule {
  const found = RULES.find((rule) => rule.selector === selector);
  if (!found) throw new Error(`no rule in brand-theme.css with selector \`${selector}\``);
  return found;
}

/**
 * The ground a Tailwind `bg-<token>/<n>` wash actually paints — the token at
 * that alpha, over whatever is behind it. Every form's error banner is
 * `bg-destructive/10 text-destructive`, so the ink there is read against this
 * and not against the page ground.
 */
function washOver(hex: string, alpha: number, ground: string): string {
  const [red, green, blue] = rgbaParts(hex).channels;
  return flattenOver(`rgba(${red}, ${green}, ${blue}, ${alpha})`, ground);
}

type Theme = 'light' | 'dark';

/** Each version's own dark block. Its light is the base block, or that and an override. */
const VERSION_DARK: Record<PaletteName, string> = {
  earth: DARK_SCOPE,
  prism: `${LIGHT_SCOPE}.palette-prism.dark`,
};

const VERSIONS = ['earth', 'prism'] as const;

/** One version of the palette, as `<html>` resolves it in each theme. */
function version(palette: PaletteName) {
  const lightTokens = resolveRootTokens(RULES, { palette, theme: 'light' });
  const darkResolved = resolveRootTokens(RULES, { palette, theme: 'dark' });
  const scopeFor = (theme: Theme) => (theme === 'light' ? lightTokens : darkResolved);
  return {
    lightTokens,
    /** What the version's dark block itself declares. */
    darkTokens: customProperties(ruleFor(VERSION_DARK[palette]).body),
    darkResolved,
    scopeFor,
    /** `veil` is the veil's opacity at each state: 0 off, 1 the site's. */
    litGrounds: (theme: Theme, veil: readonly number[]) => litGroundsOf(scopeFor(theme), veil),
    paintedAs: (theme: Theme, ground: string, veil?: readonly number[]) =>
      paintedAsOf(scopeFor(theme), ground, veil),
  };
}

/**
 * The grounds text and controls sit on. The page ground, a card and a sunk
 * surface — all three glass in the prism — and the opaque popover, which
 * <FieldHelp>, <Select> and <DropdownMenu> render onto. The read grounds are
 * where the shell puts the conversation and the workspace (t-179).
 */
const GROUNDS = [
  '--color-background',
  '--color-card',
  '--color-muted',
  '--color-popover',
  '--read-background',
  '--read-card',
  '--read-muted',
];

/** `[theme, ground]` for every combination, for `it.each`. */
const GROUND_PAIRINGS = GROUNDS.flatMap((ground) => [
  ['light', ground] as const,
  ['dark', ground] as const,
]);

const THEMES = ['light', 'dark'] as const;

// -------------------------------------------------------------------- tests

describe('app/brand-theme.css', () => {
  describe('the cascade it depends on', () => {
    it('declares nothing inside a cascade layer', () => {
      // Not a style preference. Layered rules lose to Tailwind's own layered
      // tokens by layer order, so this would disable the entire brand.
      expect(CSS).not.toMatch(/@layer/);
    });

    it('is imported after globals.css in the root layout', () => {
      const layout = readFileSync(path.join(process.cwd(), 'app', 'layout.tsx'), 'utf8');
      const globals = layout.indexOf("'@/app/globals.css'");
      const brand = layout.indexOf("'@/app/brand-theme.css'");
      expect(globals).toBeGreaterThanOrEqual(0);
      expect(brand).toBeGreaterThan(globals);
    });
  });

  describe('surface isolation — /admin must be untouched', () => {
    it('scopes every rule to the consumer surface', () => {
      // Split into compounds first. A grouped selector — `[data-surface=
      // 'consumer'] .x, .brand-display { … }` — starts with the scope while its
      // second half repaints /admin, which is precisely the escape this test
      // exists to catch, and a `startsWith` on the whole string waves it through.
      const escaped = RULES.flatMap((rule) =>
        compounds(rule.selector).filter((compound) => !compound.startsWith(LIGHT_SCOPE))
      );
      expect(escaped).toEqual([]);
    });

    it('splits a selector list only at its top level', () => {
      // The halo rule's `:is(p, h1, …)` is why the split is depth-aware: a plain
      // split on `,` would fail the case above on a rule that is scoped.
      expect(compounds('[a] :is(p, h1), [b] x')).toEqual(['[a] :is(p, h1)', '[b] x']);
    });

    it('declares nothing at :root', () => {
      // `:root` IS `<html>`, the same element carrying data-surface — so a
      // `:root` block here would repaint the admin as well.
      expect(CSS).not.toMatch(/:root/);
    });

    it('never targets the admin surface', () => {
      expect(CSS).not.toMatch(/data-surface=['"]admin['"]/);
    });
  });

  // Everything measured is measured for BOTH versions (t-204), at the same
  // thresholds: `prism` is one setting away from being live.
  describe.each(VERSIONS)('the %s version', (palette) => {
    const { lightTokens, darkTokens, darkResolved, scopeFor, litGrounds, paintedAs } =
      version(palette);

    describe('light and dark are both complete', () => {
      it('gives every dark token a light twin', () => {
        const orphans = [...darkTokens.keys()].filter((name) => !lightTokens.has(name));
        expect(orphans).toEqual([]);
      });

      it('does not restate tokens the two themes share', () => {
        // Keeps the dark block honest: a token repeated with an IDENTICAL value is
        // a second place to update, and the two will drift.
        const redundant = [...darkTokens].filter(
          ([name, value]) => lightTokens.get(name) === value
        );
        expect(redundant.map(([name]) => name)).toEqual([]);
      });

      it('uses the compound dark selector, not the descendant form', () => {
        // `.dark` sits on <html> beside data-surface. The descendant form
        // (`.dark [data-surface='consumer']`) matches nothing at this level, and
        // the whole surface would render light-on-light in dark mode.
        expect(CSS).toContain(VERSION_DARK[palette]);
        expect(CSS).not.toMatch(/\.dark\s+\[data-surface/);
      });

      it('flips color-scheme with the theme', () => {
        expect(ruleFor(LIGHT_SCOPE).body).toMatch(/color-scheme:\s*light/);
        expect(ruleFor(VERSION_DARK[palette]).body).toMatch(/color-scheme:\s*dark/);
      });
    });

    describe('the prism families (t-177)', () => {
      // The families the prism introduced. Each must have a LIGHT value — the
      // orphan check above only catches a dark-only token, not one that was
      // never declared at all, and a missing `--glow-2` renders as nothing.
      const FAMILIES = [
        '--color-ground',
        '--glow-1',
        '--glow-2',
        '--glow-3',
        '--fold',
        '--ray-core',
        '--ray-warm',
        '--ray-cool',
        '--ray-blend',
        '--ray-opacity',
        '--spark',
        '--veil',
        '--ground-halo',
        '--glass',
        '--color-sheet',
        '--read-background',
        '--read-card',
        '--read-muted',
        '--app-background',
        '--app-card',
        '--app-muted',
      ];

      it.each(FAMILIES)('declares %s in light', (name) => {
        expect(lightTokens.has(name)).toBe(true);
      });

      it.each(FAMILIES.filter((name) => name !== '--glass'))(
        'moves %s in dark, where the prism lights the page differently',
        (name) => {
          // Every one of these changes between the themes in the prototype; one
          // left unrestated would paint the light theme's glow on the umber.
          expect(darkTokens.has(name)).toBe(true);
        }
      );

      it('keeps the glass the same in both themes', () => {
        expect(darkTokens.has('--glass')).toBe(false);
      });

      it('screens the light onto the ground in dark only', () => {
        expect(token(lightTokens, '--ray-blend')).toBe('normal');
        expect(token(darkTokens, '--ray-blend')).toBe('screen');
      });

      it('stands the sparks down in dark, and only in dark', () => {
        // The ruling in the stylesheet: no spark brightness keeps muted text at
        // 4.5:1 where a spark sits behind it on the umber, so the dark spark is
        // transparent. The light spark only ever RAISES dark text's contrast.
        expect(rgbaParts(token(darkTokens, '--spark')).alpha).toBe(0);
        expect(rgbaParts(token(lightTokens, '--spark')).alpha).toBeGreaterThan(0);
      });

      it('would fail if the dark spark were the prototype’s', () => {
        // The negative control for the ruling above, measured the way the text
        // guards below measure: the prototype's spark over the dark veil.
        const withSpark = new Map(darkResolved);
        withSpark.set('--spark', 'rgba(255, 228, 196, 0.65)');
        const ground = token(withSpark, '--color-ground');
        const sparked = flattenOver(
          token(withSpark, '--spark'),
          flattenOver(token(withSpark, '--veil'), ground),
          { blend: 'screen' }
        );
        expect(
          contrastRatio(token(darkResolved, '--color-muted-foreground'), sparked)
        ).toBeLessThan(4.5);
      });

      it('lifts the halo in light and drops it in dark', () => {
        expect(token(lightTokens, '--ground-halo')).toContain('var(--color-ground)');
        expect(token(darkTokens, '--ground-halo')).toBe('none');
      });
    });

    describe("the public pages' bands, sky and closing pool (t-178)", () => {
      // The bands' etched line and the closing pool change between the themes —
      // a white line on the pale page, a warm one on the umber — so each needs a
      // light value AND a dark one, or the light theme's would paint in dark.
      const BOTH_THEMES = [
        '--band-line',
        '--band-edge',
        '--band-blush-ink',
        '--closing-base',
        '--closing-glow',
      ];
      // The dusk sky exists in light only (`home.module.css` keys it to
      // `html:not(.dark)`), so its tokens are declared once.
      const LIGHT_ONLY = [
        '--sky-top',
        '--sky-mid',
        '--sky-low',
        '--sky-glow-warm',
        '--sky-glow-cool',
        '--sky-streak',
        '--sky-streak-warm',
        '--sky-streak-cool',
      ];

      it.each(BOTH_THEMES)('declares %s in light and moves it in dark', (name) => {
        expect(lightTokens.has(name)).toBe(true);
        expect(darkTokens.has(name)).toBe(true);
        expect(token(darkTokens, name)).not.toBe(token(lightTokens, name));
      });

      it.each(LIGHT_ONLY)('declares %s in light only, where the sky is drawn', (name) => {
        expect(lightTokens.has(name)).toBe(true);
        expect(darkTokens.has(name)).toBe(false);
      });

      it('keeps the sky deep enough for the light to show, and translucent', () => {
        // The sky is the dark the flower's light needs; a top that drifted pale
        // would put a light flower on a light page. And it is not opaque, so the
        // page's own streaks still read faintly through it.
        for (const name of ['--sky-top', '--sky-mid', '--sky-low']) {
          const { alpha } = rgbaParts(token(lightTokens, name));
          expect(alpha).toBeGreaterThan(0.5);
          expect(alpha).toBeLessThan(1);
        }
      });
    });

    describe('the page, the sheets and the glass', () => {
      it('paints the page with the opaque ground', () => {
        // `globals.css` paints <body> with `--color-background`, which is glass in
        // the prism; glass over nothing is the browser's white.
        expect(ruleFor(`${LIGHT_SCOPE} body`).body).toMatch(
          /background-color:\s*var\(--color-ground\)/
        );
        expect(rgbaParts(token(lightTokens, '--color-ground')).alpha).toBe(1);
        expect(rgbaParts(token(darkTokens, '--color-ground')).alpha).toBe(1);
      });

      it('makes every dialog a solid sheet', () => {
        // A dialog's ground is `bg-background`; as glass it would show the page
        // through the dialog. Each glass token is re-pointed at an opaque one.
        const rule = RULES.find((candidate) => candidate.selector.includes("[role='dialog']"));
        expect(compounds(rule?.selector ?? '')).toEqual([
          `${LIGHT_SCOPE} [role='dialog']`,
          `${LIGHT_SCOPE} [role='alertdialog']`,
        ]);
        const sheet = customProperties(rule?.body ?? '');
        for (const name of ['--color-background', '--color-card', '--color-muted']) {
          const target = token(sheet, name).match(/^var\((--[\w-]+)\)$/)?.[1];
          expect(target, `${name} inside a dialog`).toBeDefined();
          for (const theme of THEMES) {
            expect(rgbaParts(token(scopeFor(theme), target as string)).alpha).toBe(1);
          }
        }
      });

      it('gives a card the glass blur, from the token', () => {
        expect(ruleFor(`${LIGHT_SCOPE} .bg-card`).body).toMatch(
          /backdrop-filter:\s*var\(--glass\)/
        );
      });

      it("thins the shell's frame and keeps its reading panes nearly solid (t-179)", () => {
        // The three tiers `prism/app.html` draws. Each re-scope points the three
        // glass tokens at its tier, so every `bg-background`, `bg-card` and
        // `bg-muted` inside takes the tier's value without a class changing.
        const tiers = [
          [`${LIGHT_SCOPE} [data-prism='app'] ~ *`, 'app'],
          [`${LIGHT_SCOPE} :is([data-pane='chat'], [data-pane='ws'])`, 'read'],
        ] as const;
        for (const [selector, tier] of tiers) {
          const declared = customProperties(ruleFor(selector).body);
          expect(Object.fromEntries(declared)).toEqual({
            '--color-background': `var(--${tier}-background)`,
            '--color-card': `var(--${tier}-card)`,
            '--color-muted': `var(--${tier}-muted)`,
          });
        }
      });

      it('lets more light through the frame than through the reading panes', () => {
        // The ordering the tiers exist for. If the frame were ever as thick as
        // where you read, the shell would be an opaque slab again.
        for (const theme of THEMES) {
          for (const role of ['background', 'card', 'muted']) {
            const frame = rgbaParts(token(scopeFor(theme), `--app-${role}`)).alpha;
            const read = rgbaParts(token(scopeFor(theme), `--read-${role}`)).alpha;
            expect(frame, `${theme} ${role}`).toBeLessThan(read);
            expect(read, `${theme} ${role}`).toBeLessThan(1);
          }
        }
      });

      it('puts the halo on site text only', () => {
        // Keyed on the site's ground, so the shell's panes carry no halo.
        const halo = RULES.find((rule) => rule.body.includes('var(--ground-halo)'));
        expect(halo?.selector).toContain("[data-prism='site']");
      });
    });

    describe('text clears WCAG AA over the light (D5, t-177)', () => {
      // Body text, secondary text and links, on every ground they land on, in
      // each theme. `%s` three times: a failure names the ink, theme and ground.
      it.each(
        GROUND_PAIRINGS.flatMap(([theme, ground]) => INKS.map((ink) => [ink, theme, ground]))
      )('%s in %s on %s', (ink, theme, ground) => {
        const ratio = worstContrast(
          token(scopeFor(theme as Theme), ink),
          paintedAs(theme as Theme, ground)
        );
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      it.each(THEMES.flatMap((theme) => INKS.map((ink) => [ink, theme])))(
        '%s in %s straight on the ground, inside the veil',
        (ink, theme) => {
          const ratio = worstContrast(
            token(scopeFor(theme as Theme), ink),
            litGrounds(theme as Theme, [1])
          );
          expect(ratio).toBeGreaterThanOrEqual(4.5);
        }
      );

      // The shell (t-179): the frame and the reading panes, over the shell's
      // light — the veil off, and at the quarter strength the shell gives it.
      it.each(
        SHELL_GROUNDS.flatMap((ground) =>
          THEMES.flatMap((theme) => INKS.map((ink) => [ink, theme, ground]))
        )
      )('%s in %s on %s in the shell', (ink, theme, ground) => {
        const ratio = worstContrast(
          token(scopeFor(theme as Theme), ink),
          paintedAs(theme as Theme, ground, SHELL_VEIL)
        );
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      // And the shell's controls: destructive text at AA, and the boundary and
      // the ring at 1.4.11's 3:1, on the same glass and the same light.
      it.each(SHELL_GROUNDS.flatMap((ground) => THEMES.map((theme) => [theme, ground])))(
        '%s: destructive text, the control boundary and the focus ring on %s in the shell',
        (theme, ground) => {
          const scope = scopeFor(theme as Theme);
          const grounds = paintedAs(theme as Theme, ground, SHELL_VEIL);
          expect(
            worstContrast(token(scope, '--color-status-red-ink'), grounds)
          ).toBeGreaterThanOrEqual(4.5);
          for (const mark of MARKS) {
            expect(worstContrastOn(token(scope, mark), grounds)).toBeGreaterThanOrEqual(3);
          }
        }
      );

      it("would fail on the prototype's dark frame", () => {
        // The negative control for the frame's measured deviation: at the
        // prototype's dark alphas, muted text in the nav falls below AA.
        const prototype = new Map(darkResolved);
        prototype.set('--app-muted', 'rgba(44, 35, 31, 0.48)');
        const ratio = worstContrast(
          token(prototype, '--color-muted-foreground'),
          paintedAsOf(prototype, '--app-muted', SHELL_VEIL)
        );
        expect(ratio).toBeLessThan(4.5);
      });

      it('would fail on the bare ground outside the veil', () => {
        // The negative control, and the reason the ground keys its veil to the
        // reading column: without it, links at a line's edge fall below AA in
        // light, and muted text far below it in dark.
        expect(
          worstContrast(token(lightTokens, '--color-secondary-ink'), litGrounds('light', [0]))
        ).toBeLessThan(4.5);
        expect(
          worstContrast(token(darkResolved, '--color-muted-foreground'), litGrounds('dark', [0]))
        ).toBeLessThan(4.5);
      });

      it('measures over a light that is actually lit', () => {
        // Proves the model is not inert: a glow, a ray and the veil each move the
        // ground. If `litGrounds` ever returned only the ground, every case above
        // would be measuring the flat page the prism replaced.
        for (const theme of THEMES) {
          const grounds = new Set(litGrounds(theme, [0, 1]));
          expect(grounds.size).toBeGreaterThan(20);
          expect(grounds.has(token(scopeFor(theme), '--color-ground'))).toBe(true);
        }
      });
    });

    describe('the detail ink holds small lettering (t-204)', () => {
      it.each(GROUND_PAIRINGS)('%s: small lettering in the detail ink on %s', (theme, ground) => {
        const ink = token(scopeFor(theme), '--color-detail-ink');
        expect(worstContrast(ink, paintedAs(theme, ground))).toBeGreaterThanOrEqual(4.5);
      });

      it.each(THEMES)('%s: the detail ink straight on the ground, and in the shell', (theme) => {
        const ink = token(scopeFor(theme), '--color-detail-ink');
        expect(worstContrast(ink, litGrounds(theme, [1]))).toBeGreaterThanOrEqual(4.5);
        for (const ground of SHELL_GROUNDS) {
          expect(
            worstContrast(ink, paintedAs(theme, ground, SHELL_VEIL)),
            ground
          ).toBeGreaterThanOrEqual(4.5);
        }
      });
    });

    describe('controls are visible (t-18)', () => {
      // Every assertion below pairs a mark against the grounds it lands on,
      // because that is what WCAG 1.4.11 governs. Two adjacencies are knowingly
      // outside them: `--color-input` against `--color-primary` (a <Switch>'s
      // off-track beside its on-track), and `--color-ring` against a filled
      // button's own fill — which `components/app/ui/button.tsx` closes with an
      // offset outline, so the indicator clears the ground instead.

      it.each(THEMES)('%s: a pale label on a filled destructive button at AA', (theme) => {
        // The fill holds across both themes; the label is each theme's own.
        const ratio = contrastRatio(
          token(scopeFor(theme), '--color-destructive-foreground'),
          token(lightTokens, '--color-destructive')
        );
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      // `--color-destructive` has two roles pulling opposite ways: a FILL dark
      // enough to hold its label, and INK light enough to read on the umber. The
      // ink role is sent to `--color-status-red-ink` by a rule after the dark
      // block, so the guards below read the status ink, because that is what
      // paints.

      it.each(GROUND_PAIRINGS)('%s: destructive TEXT on a bare %s', (theme, ground) => {
        const ratio = worstContrast(
          token(scopeFor(theme), '--color-status-red-ink'),
          paintedAs(theme, ground)
        );
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      // The grounds an error BANNER can appear on. Not the popover or a read
      // ground: no component renders `bg-destructive/10` there.
      const BANNER_GROUNDS = ['--color-background', '--color-card', '--color-muted'];

      it.each(
        BANNER_GROUNDS.flatMap((ground) => [['light', ground] as const, ['dark', ground] as const])
      )('%s: destructive TEXT on a bg-destructive/10 wash over %s', (theme, ground) => {
        // The wash eats margin the bare-ground guard above cannot see. The FILL is
        // read from the light block in both themes, because it holds across both.
        const washes = paintedAs(theme, ground).map((painted) =>
          washOver(token(lightTokens, '--color-destructive'), 0.1, painted)
        );
        expect(
          worstContrast(token(scopeFor(theme), '--color-status-red-ink'), washes)
        ).toBeGreaterThanOrEqual(4.5);
      });

      it('sends the destructive TEXT role away from the fill', () => {
        // The measurement above is only about what ships if this rule exists and
        // points where it says. Delete the rule and `text-destructive` silently
        // falls back to the fill value, with nothing else noticing.
        const rule = ruleFor(`${LIGHT_SCOPE} .text-destructive`);
        expect(rule.body).toMatch(/color:\s*var\(--color-status-red-ink\)/);
        expect(token(lightTokens, '--color-status-red-ink')).not.toBe(
          token(lightTokens, '--color-destructive')
        );
      });

      it('would fail if the ink role were left on the fill', () => {
        // The fill value is what `text-destructive` resolves to without the rule,
        // and in dark on the popover it is far below AA.
        expect(
          contrastRatio(
            token(lightTokens, '--color-destructive'),
            token(darkTokens, '--color-popover')
          )
        ).toBeLessThan(4.5);
      });

      it('holds the destructive fill across both themes', () => {
        // A dark-only restatement is how a 2.99:1 pairing once got in — the status
        // red lightens for its badge, and that lighter value under a label fails.
        expect(darkTokens.has('--color-destructive')).toBe(false);
        expect(darkTokens.has('--color-destructive-foreground')).toBe(false);
      });

      it.each(GROUND_PAIRINGS)('%s: the control boundary on %s clears 1.4.11', (theme, ground) => {
        // `--color-input` is the edge of <Input>, <Textarea>, <SelectTrigger>,
        // <Checkbox> and the outline <Button>, and the off-track FILL of
        // <Switch>. WCAG 1.4.11 asks 3:1 of anything needed to identify a control.
        const ratio = worstContrastOn(
          token(scopeFor(theme), '--color-input'),
          paintedAs(theme, ground)
        );
        expect(ratio).toBeGreaterThanOrEqual(3);
      });

      it.each(GROUND_PAIRINGS)('%s: the focus ring on %s clears 1.4.11', (theme, ground) => {
        // The ring is a state indicator, so the same 3:1 applies — and it is the
        // one that matters most, because a focus ring is the only thing telling
        // a keyboard user where they are.
        const ratio = worstContrastOn(
          token(scopeFor(theme), '--color-ring'),
          paintedAs(theme, ground)
        );
        expect(ratio).toBeGreaterThanOrEqual(3);
      });

      it('keeps the focus ring on the secondary ink in both themes', () => {
        // The ring is declared as a hex so this file can measure it, which means
        // the two can drift — this is what notices.
        expect(token(lightTokens, '--color-ring')).toBe(
          token(lightTokens, '--color-secondary-ink')
        );
        expect(token(darkTokens, '--color-ring')).toBe(token(darkTokens, '--color-secondary-ink'));
      });

      it('leaves the decorative hairline decorative', () => {
        // The whole point of moving `--color-input` alone was NOT to coarsen the
        // rest. A later "just make the borders 3:1 too" would repaint every card
        // and divider in the product, so it fails here first.
        const dark = {
          earth: ['rgba(197, 167, 138, 0.24)', 'rgba(197, 167, 138, 0.15)'],
          prism: ['rgba(242, 214, 190, 0.16)', 'rgba(242, 214, 190, 0.09)'],
        }[palette];
        expect(token(lightTokens, '--color-border')).toBe('rgba(92, 74, 82, 0.2)');
        expect(token(lightTokens, '--color-divider')).toBe('rgba(92, 74, 82, 0.12)');
        expect(token(darkTokens, '--color-border')).toBe(dark[0]);
        expect(token(darkTokens, '--color-divider')).toBe(dark[1]);
      });

      it('would fail if the boundary or the ring were left on the decorative values', () => {
        // Proves the measurements above can actually fail. Without it they pass
        // for free if `contrastOn` ever returned something inert.
        expect(
          worstContrastOn(token(lightTokens, '--color-border'), paintedAs('light', '--color-muted'))
        ).toBeLessThan(3);
        expect(
          worstContrastOn(token(darkTokens, '--color-border'), paintedAs('dark', '--color-card'))
        ).toBeLessThan(3);
        // The prism's own `.input` edge is the hairline; that is the deviation.
        expect(
          worstContrastOn('rgba(31, 26, 28, 0.4)', paintedAs('light', '--color-muted'))
        ).toBeLessThan(3);
      });

      it('composites an alpha rather than measuring the channels raw', () => {
        // The helper is load-bearing: read raw, a hairline's channels measure as
        // if it were opaque, and every boundary assertion above would pass while
        // the line stayed invisible.
        expect(flattenOver('rgba(17, 24, 26, 0.5)', '#f3f0ec')).toBe('#828483');
        expect(flattenOver('#a95146', '#f3f0ec')).toBe('#a95146');
        expect(() => flattenOver('oklch(0.5 0 0)', '#f3f0ec')).toThrow(/cannot composite/);
        expect(washOver('#a95146', 0.1, '#f3f0ec')).toBe('#ece0db');
        // And the screen blend the dark rays use: white screened is white, black
        // screened is the ground, at full strength.
        expect(flattenOver('#ffffff', '#2c2421', { blend: 'screen', opacity: 1 })).toBe('#ffffff');
        expect(flattenOver('#000000', '#2c2421', { blend: 'screen', opacity: 1 })).toBe('#2c2421');
      });
    });

    describe('a filled control is still legible while you are on it (t-2)', () => {
      // shadcn writes a filled button's hover as a 90% alpha of its own fill,
      // which composites against whatever is behind it and lands somewhere nobody
      // measured. The fix is a hover TOKEN per filled variant, which is a known
      // colour and therefore measurable. That the COMPONENT reaches for the token
      // rather than the alpha is asserted in
      // `tests/unit/components/app/ui/button.test.tsx`.
      //
      // The prism moves the primary and secondary fills between themes, so each
      // theme is measured against its own fill, hover and label.

      const FILLED_VARIANTS = [
        ['primary', '--color-primary', '--color-primary-hover', '--color-primary-foreground'],
        [
          'secondary',
          '--color-secondary',
          '--color-secondary-hover',
          '--color-secondary-foreground',
        ],
        [
          'destructive',
          '--color-destructive',
          '--color-destructive-hover',
          '--color-destructive-foreground',
        ],
      ] as const;

      const VARIANT_THEMES = FILLED_VARIANTS.flatMap((variant) =>
        THEMES.map((theme) => [...variant, theme] as const)
      );

      it.each(VARIANT_THEMES)(
        '%s carries its label on the hover fill (%s, %s, %s, %s)',
        (_name, _rest, hover, ink, theme) => {
          const scope = scopeFor(theme);
          expect(contrastRatio(token(scope, ink), token(scope, hover))).toBeGreaterThanOrEqual(4.5);
        }
      );

      it.each(VARIANT_THEMES)(
        '%s carries its label at rest (%s, %s, %s, %s)',
        (_name, rest, _hover, ink, theme) => {
          const scope = scopeFor(theme);
          expect(contrastRatio(token(scope, ink), token(scope, rest))).toBeGreaterThanOrEqual(4.5);
        }
      );

      it.each(VARIANT_THEMES)(
        '%s hovers DARKER than it rests (%s, %s, %s, %s)',
        (_name, rest, hover, ink, theme) => {
          // The direction is the property, not the threshold. A hover that deepens
          // can only IMPROVE a label's contrast — so this is what stops a future
          // edit satisfying the case above with a value that happens to clear 4.5
          // while lifting off the resting colour.
          const scope = scopeFor(theme);
          const atRest = contrastRatio(token(scope, ink), token(scope, rest));
          const onHover = contrastRatio(token(scope, ink), token(scope, hover));
          expect(onHover).toBeGreaterThan(atRest);
        }
      );

      it('restates a hover in dark exactly when its fill moves', () => {
        // A fill restated in dark with no hover beside it would hover to the
        // LIGHT theme's step of a different colour — which is the 3.84:1 defect
        // t-2 found, arriving by another route.
        for (const [, rest, hover] of FILLED_VARIANTS) {
          expect(darkTokens.has(hover), hover).toBe(darkTokens.has(rest));
        }
      });

      it('would fail on a hover that lifts', () => {
        // The negative control: the pressed orange that once hovered this button
        // is LIGHTER than either version's fill, and the direction case catches it.
        const ink = token(lightTokens, '--color-primary-foreground');
        expect(contrastRatio(ink, '#b5633b')).toBeLessThan(
          contrastRatio(ink, token(lightTokens, '--color-primary'))
        );
      });

      it('puts a label on a selected chip at AA, which the named heather does not', () => {
        // The heather is named for reading, not for sitting on: as a fill it is
        // 4.25:1. `--color-selected` is that hue three points darker, and a token
        // of its own because the status hues LIGHTEN in dark mode for badge use.
        const ink = token(lightTokens, '--color-selected-foreground');
        expect(contrastRatio(ink, token(lightTokens, '--color-selected'))).toBeGreaterThanOrEqual(
          4.5
        );
        expect(contrastRatio(ink, token(lightTokens, '--color-selected-hover'))).toBeGreaterThan(
          contrastRatio(ink, token(lightTokens, '--color-selected'))
        );
        expect(darkTokens.has('--color-selected')).toBe(false);
        // The negative control: the named heather is what this replaced.
        expect(contrastRatio(ink, token(lightTokens, '--color-status-purple'))).toBeLessThan(4.5);
      });

      it.each(GROUND_PAIRINGS)('%s: the info banner reads on %s', (theme, ground) => {
        // `Banner`'s `info` tone: the ink on the wash it is painted on, over every
        // colour the ground under that wash can be.
        const scope = scopeFor(theme);
        const washes = paintedAs(theme, ground).map((painted) =>
          flattenOver(token(scope, '--color-status-blue-bg'), painted)
        );
        expect(
          worstContrast(token(scope, '--color-status-blue-ink'), washes)
        ).toBeGreaterThanOrEqual(4.5);
        // The base carries the dot and the edge, which are non-text (1.4.11).
        expect(
          worstContrastOn(token(scope, '--color-status-blue'), paintedAs(theme, ground))
        ).toBeGreaterThanOrEqual(3);
      });

      it('gives the lotus its own values rather than borrowing UI roles', () => {
        // The bloom is a MARK. `--color-secondary` is byte-identical to the outer
        // petal today and is a UI role that can be re-tuned for contrast. This
        // pins the prism's iris and rose-gold on the lotus tokens themselves.
        expect(token(lightTokens, '--color-lotus-petal-outer')).toBe('#55609a');
        expect(token(lightTokens, '--color-lotus-petal-mid')).toBe('#7f86be');
        expect(token(lightTokens, '--color-lotus-petal-inner')).toBe('#b4bce4');
        expect(token(lightTokens, '--color-lotus-core')).toBe('#b86e4c');
        // A mark does not change between modes, so none of them is restated —
        // and the still marks are baked once on the strength of it.
        const lotusInDark = [...darkTokens.keys()].filter((name) =>
          name.startsWith('--color-lotus')
        );
        expect(lotusInDark).toEqual([]);
      });

      it('holds the cinema across both themes', () => {
        // A cinema is dark whatever the page is, so none of it is restated.
        const cinemaInDark = [...darkTokens.keys()].filter((name) =>
          name.startsWith('--color-cinema')
        );
        expect(cinemaInDark).toEqual([]);
      });
    });
  });

  describe("Lelañea's palette (t-204)", () => {
    const { lightTokens, darkResolved, scopeFor, paintedAs } = version('earth');

    it('gives each of her six colours the job she named for it', () => {
      expect(token(darkResolved, '--color-ground')).toBe('#29241f'); // Deep Earth
      expect(token(darkResolved, '--color-popover')).toBe('#383029'); // Warm Umber
      expect(rgbaParts(token(darkResolved, '--color-card')).channels).toEqual([56, 48, 41]);
      expect(token(darkResolved, '--color-primary')).toBe('#a75e36'); // Burnished Copper
      expect(token(darkResolved, '--color-accent-ink')).toBe('#c5a78a'); // Champagne
      expect(token(darkResolved, '--color-heading')).toBe('#f4eae0'); // Soft Ivory
      expect(token(darkResolved, '--color-foreground')).toBe('#f4eae0');
      // Earthy Mauve, as the wash behind the page you are on.
      expect(rgbaParts(token(darkResolved, '--color-secondary-wash')).channels).toEqual([
        165, 132, 141,
      ]);
    });

    it('takes the copper for the main button in light, and changes nothing else there', () => {
      const prism = version('prism').lightTokens;
      const moved = [...lightTokens].filter(([name, value]) => prism.get(name) !== value);
      expect(moved.map(([name]) => name).sort()).toEqual([
        '--color-dropcap',
        '--color-primary',
        '--color-primary-hover',
      ]);
      expect(token(lightTokens, '--color-primary')).toBe('#a75e36');
      expect(token(lightTokens, '--color-dropcap')).toBe('var(--color-detail-ink)');
    });

    it('labels the button in something lighter than her ivory, which fails on copper', () => {
      const copper = token(lightTokens, '--color-primary');
      expect(contrastRatio('#f4eae0', copper)).toBeLessThan(4.5);
      expect(
        contrastRatio(token(darkResolved, '--color-primary-foreground'), copper)
      ).toBeGreaterThanOrEqual(4.5);
    });

    it('never writes in the copper: what was written in the primary takes the detail ink', () => {
      const rule = RULES.find((candidate) => candidate.selector.includes('.text-primary,'));
      expect(compounds(rule?.selector ?? '')).toEqual([
        `${LIGHT_SCOPE}:not(.palette-prism) .text-primary`,
        `${LIGHT_SCOPE}:not(.palette-prism) .hover\\:text-primary:hover`,
      ]);
      expect(rule?.body).toMatch(/color:\s*var\(--color-detail-ink\)/);
      // Why: the copper as ink, in each theme.
      for (const theme of THEMES) {
        expect(
          worstContrast(token(scopeFor(theme), '--color-primary'), paintedAs(theme, '--color-card'))
        ).toBeLessThan(4.5);
      }
    });

    it("gives shadcn's own buttons the measured hover, not an alpha of the copper", () => {
      const rule = RULES.find((candidate) => candidate.selector.includes('bg-primary'));
      expect(compounds(rule?.selector ?? '')).toEqual([
        `${LIGHT_SCOPE}:not(.palette-prism) .hover\\:bg-primary\\/90:hover`,
        `${LIGHT_SCOPE}:not(.palette-prism) .hover\\:bg-primary\\/80:hover`,
      ]);
      expect(rule?.body).toMatch(/background-color:\s*var\(--color-primary-hover\)/);
      // Why: at 90% over the light card the label falls below AA.
      const alpha = washOver(
        token(lightTokens, '--color-primary'),
        0.9,
        token(lightTokens, '--color-popover')
      );
      expect(contrastRatio(token(lightTokens, '--color-primary-foreground'), alpha)).toBeLessThan(
        4.5
      );
    });

    it.each(THEMES)('%s: the plot, its hover, the drop cap and the lines clear 3:1', (theme) => {
      const scope = scopeFor(theme);
      const read = (name: string) => {
        const value = token(scope, name);
        const alias = value.match(/^var\((--[\w-]+)\)$/)?.[1];
        return alias ? token(scope, alias) : value;
      };
      const grounds = [
        ...paintedAs(theme, '--color-background'),
        ...paintedAs(theme, '--read-background', SHELL_VEIL),
      ];
      for (const name of ['--color-bar', '--color-bar-hover', '--color-dropcap']) {
        expect(worstContrastOn(read(name), grounds), name).toBeGreaterThanOrEqual(3);
      }
    });

    it('keeps the words in a member’s own bubble readable', () => {
      for (const theme of THEMES) {
        const scope = scopeFor(theme);
        expect(
          contrastRatio(
            token(scope, '--color-secondary-foreground'),
            token(scope, '--color-user-bubble')
          )
        ).toBeGreaterThanOrEqual(4.5);
      }
    });

    it.each(
      ['green', 'yellow', 'red', 'purple', 'blue'].flatMap((hue) =>
        ['--read-background', '--read-card', '--color-popover'].map((ground) => [hue, ground])
      )
    )('dark: the %s status reads on its wash over %s', (hue, ground) => {
      const washes = paintedAs('dark', ground, SHELL_VEIL).map((painted) =>
        flattenOver(token(darkResolved, `--color-status-${hue}-bg`), painted)
      );
      expect(
        worstContrast(token(darkResolved, `--color-status-${hue}-ink`), washes)
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        worstContrastOn(
          token(darkResolved, `--color-status-${hue}`),
          paintedAs('dark', ground, SHELL_VEIL)
        )
      ).toBeGreaterThanOrEqual(3);
    });
  });

  describe('the prism version is what shipped before (t-204)', () => {
    // `tests/fixtures/app/prism-palette.json` was written from
    // `app/brand-theme.css` on main at 766b6bdfc, before this palette existed.
    // It is a record and is never regenerated from the file it judges.
    const SKY = "[data-dot-ground='sky']";
    const added = [
      '--color-bar-hover',
      '--color-detail-ink',
      '--color-dropcap',
      // The small mark's own colours (t-210): no palette changes them.
      '--color-mark-rose',
      '--color-mark-gold',
      '--color-mark-core',
    ];

    it.each(THEMES)('%s: every token has the value it had', (theme) => {
      const now = resolveRootTokens(RULES, { palette: 'prism', theme });
      expect(added.filter((name) => !now.delete(name))).toEqual([]);
      expect(Object.fromEntries(now)).toEqual(shipped.tokens[theme]);
    });

    it("the flower on light mode's sky has the values it had", () => {
      const now = resolveRootTokens(RULES, { palette: 'prism', theme: 'light' }, SKY);
      for (const name of added) now.delete(name);
      expect(Object.fromEntries(now)).toEqual(shipped.tokens.sky);
    });

    it('paints a bar hover and a drop cap with what those places used before', () => {
      // A bar's hover and a drop cap were the primary. Nothing in the prism
      // reads the detail ink except by the later introduction screens.
      for (const theme of THEMES) {
        const now = resolveRootTokens(RULES, { palette: 'prism', theme });
        expect(token(now, '--color-bar-hover')).toBe('var(--color-primary)');
        expect(token(now, '--color-dropcap')).toBe('var(--color-primary)');
      }
    });

    it('reaches it with the same rules, and none of the new ones', () => {
      const rules = RULES.filter(({ selector }) => /\s/.test(selector.replace(/,\s+/g, ',')))
        .filter(({ selector }) => !selector.includes(SKY))
        .map(({ selector, body }) => ({ selector: squash(selector), body: squash(body) }));
      const forEarthOnly = rules.filter(({ selector }) =>
        selector.includes(':not(.palette-prism)')
      );
      expect(forEarthOnly).toHaveLength(2);
      for (const { selector } of forEarthOnly) {
        expect(compounds(selector).every((part) => part.includes(':not(.palette-prism)'))).toBe(
          true
        );
      }
      expect(rules.filter((rule) => !forEarthOnly.includes(rule))).toEqual(shipped.rules);
    });

    it('would notice one token moving', () => {
      // The control: hers is not what shipped, in either theme.
      for (const theme of THEMES) {
        const hers = resolveRootTokens(RULES, { palette: 'earth', theme });
        expect(Object.fromEntries(hers)).not.toMatchObject(shipped.tokens[theme]);
      }
    });
  });

  describe('typography', () => {
    const { lightTokens } = version('earth');

    it('maps the three next/font variables onto the font tokens', () => {
      expect(token(lightTokens, '--font-sans')).toContain('var(--font-brand-sans)');
      expect(token(lightTokens, '--font-serif')).toContain('var(--font-brand-display)');
      expect(token(lightTokens, '--font-quote')).toContain('var(--font-brand-quote)');
    });

    it('gives every family a fallback stack', () => {
      // A bare `var(--font-brand-sans)` renders in the browser default for the
      // whole of the font's load, and forever if the load fails.
      for (const name of ['--font-sans', '--font-serif', '--font-quote']) {
        expect(token(lightTokens, name).split(',').length).toBeGreaterThan(1);
      }
    });

    it('ships the four registers as consumer-scoped classes', () => {
      for (const register of ['brand-display', 'brand-quote', 'brand-eyebrow', 'brand-num']) {
        expect(RULES.some((rule) => rule.selector === `${LIGHT_SCOPE} .${register}`)).toBe(true);
      }
    });

    it('lets a utility set the colour of every register', () => {
      // These rules are unlayered, so they beat Tailwind utilities on the same
      // element — and `@layer utilities` is where ARBITRARY values land too, so
      // even `text-[var(--color-heading)]` would lose. A `color` here could
      // therefore not be overridden by any class at all. Type is the register's;
      // colour is the caller's.
      for (const register of ['brand-display', 'brand-quote', 'brand-eyebrow', 'brand-num']) {
        expect(ruleFor(`${LIGHT_SCOPE} .${register}`).body).not.toMatch(/(^|[\s;]) *color:/);
      }
    });

    it('does not force casing on the eyebrow', () => {
      // §6.10 says eyebrows MAY be lowercase; forcing it would strip the capital
      // from Lelanea's name wherever an eyebrow carries it.
      expect(ruleFor(`${LIGHT_SCOPE} .brand-eyebrow`).body).not.toMatch(/text-transform/);
    });
  });
});
