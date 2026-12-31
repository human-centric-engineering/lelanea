// @vitest-environment happy-dom

/**
 * The email chrome — the one property a screenshot cannot hold: that its
 * colours ARE the brand tokens, not a copy that drifted.
 *
 * Reads `app/brand-theme.css` from the tree on purpose: the palette is written
 * out in the component because email has no `var()`, so the only thing tying
 * it to the theme is this test. It reads the repo root, and is not an
 * always-run test — its trigger is the component, which imports nothing from
 * the CSS; a theme change alone would not select it. That gap is accepted and
 * named here rather than papered over: the theme's own tests will not notice
 * an email, and this one will not notice the theme until the next email edit.
 *
 * @see components/app/emails/lelanea-email.tsx
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { render } from '@react-email/render';
import { Text } from '@react-email/components';
import { describe, expect, it, vi } from 'vitest';

import {
  CardLink,
  EMAIL_PALETTES,
  LelaneaEmail,
  styles,
} from '@/components/app/emails/lelanea-email';
import {
  contrastRatio,
  parseRules,
  resolveRootTokens,
  stripCssComments,
  token,
} from '@/tests/helpers/app/prism-light';

const RULES = parseRules(
  stripCssComments(readFileSync(path.join(process.cwd(), 'app', 'brand-theme.css'), 'utf8'))
);

const THEME_KEYS = [
  ['background', 'ground'],
  ['card', 'popover'],
  ['heading', 'heading'],
  ['foreground', 'foreground'],
  ['muted', 'muted-foreground'],
] as const;

describe.each(['earth', 'prism'] as const)(
  'LelaneaEmail — the %s palette is the theme',
  (palette) => {
    const light = resolveRootTokens(RULES, { palette, theme: 'light' });
    const dark = resolveRootTokens(RULES, { palette, theme: 'dark' });

    it.each([
      ...THEME_KEYS,
      ['primary', 'primary'],
      ['primaryForeground', 'primary-foreground'],
      ['link', palette === 'prism' ? 'primary' : 'detail-ink'],
      ['divider', 'divider'],
    ] as const)('%s is --color-%s', (key, name) => {
      expect(EMAIL_PALETTES[palette].light[key]).toBe(token(light, `--color-${name}`));
    });

    it.each(THEME_KEYS)('dark %s is the .dark --color-%s', (key, name) => {
      expect(EMAIL_PALETTES[palette].dark[key]).toBe(token(dark, `--color-${name}`));
    });
  }
);

describe('LelaneaEmail — which version it wears', () => {
  it('wears Lelañea’s with no setting', () => {
    expect(styles.button.backgroundColor).toBe('#a75e36');
    expect(styles.link.color).toBe(EMAIL_PALETTES.earth.light.link);
  });

  it('wears the prism when the deployment does', async () => {
    vi.resetModules();
    vi.doMock('@/lib/env', () => ({ env: { LELANEA_PALETTE: 'prism' } }));
    const email = await import('@/components/app/emails/lelanea-email');
    expect(email.styles.button.backgroundColor).toBe('#8f5446');
    vi.doUnmock('@/lib/env');
    vi.resetModules();
  });

  it('writes a link that can be read on the card, light and dark', async () => {
    const { light, dark } = EMAIL_PALETTES.earth;
    expect(dark.link).toBe(
      token(resolveRootTokens(RULES, { palette: 'earth', theme: 'dark' }), '--color-detail-ink')
    );
    expect(contrastRatio(light.link, light.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark.link, dark.card)).toBeGreaterThanOrEqual(4.5);

    const html = await render(<CardLink href="https://example.com">here</CardLink>);
    expect(html).toContain('lelanea-link');
  });
});

describe('LelaneaEmail — the frame', () => {
  async function frame() {
    return render(
      <LelaneaEmail preview="A preview." baseUrl="https://example.com" reason="Because.">
        <Text>the words</Text>
      </LelaneaEmail>
    );
  }

  it('paints the ground on a classed element, so the dark-mode rule can reach it', async () => {
    // React Email mirrors Body's inline background onto a wrapping <td> that
    // carries no class; a rule on <body> alone left a light ground painted over
    // a dark one. The ground lives on our own Section and the rule targets it.
    const html = await frame();
    expect(html).toMatch(/class="[^"]*lelanea-ground/);
    expect(html).toContain('.lelanea-ground { background-color:');
    expect(html).toContain('@media (prefers-color-scheme: dark)');
    expect(html).toContain('<meta name="color-scheme" content="light dark"');
  });

  it('carries the lotus as a PNG from the app origin, with empty alt', async () => {
    const html = await frame();
    expect(html).toContain('src="https://example.com/lotus-mark.png"');
    expect(html).toMatch(/<img[^>]*alt=""[^>]*lotus-mark\.png|<img[^>]*lotus-mark\.png[^>]*alt=""/);
  });

  it('puts the preview, the words and the reason where they belong', async () => {
    const html = await frame();
    expect(html).toContain('A preview.');
    expect(html).toContain('the words');
    expect(html).toContain('Because.');
  });
});
