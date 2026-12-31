/**
 * Which palette a deployment shows (t-204): the setting, its fallback, and how
 * it reaches `<html>` through the one string of ours the root layout prints.
 *
 * FORK NOTE: reads the real `lib/app/env.ts`, because the setting's fallback is
 * what is being tested. A fork that adds a key there, or drops this one, should
 * update the whole-object expectations below to its own schema's defaults.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { appEnvSchema } from '@/lib/app/env';
import { DEFAULT_PALETTE, paletteClass, resolvePalette } from '@/lib/app/theme/palette';

describe('the palette setting', () => {
  it('is Lelañea’s when nothing is set', () => {
    expect(DEFAULT_PALETTE).toBe('earth');
    expect(resolvePalette(undefined)).toBe('earth');
  });

  it.each(['', '  ', 'teal', 'prism2', 'palette-prism', 'constructor'])(
    'falls back to Lelañea’s on the unknown value %j',
    (value) => {
      expect(resolvePalette(value)).toBe('earth');
    }
  );

  it.each(['prism', 'PRISM', ' prism\n'])('takes %j as the prism', (value) => {
    expect(resolvePalette(value)).toBe('prism');
  });

  it('never stops a deployment starting', () => {
    expect(appEnvSchema.parse({})).toEqual({ LELANEA_PALETTE: 'earth' });
    expect(appEnvSchema.parse({ LELANEA_PALETTE: 'prism' })).toEqual({ LELANEA_PALETTE: 'prism' });
  });

  it('marks the page only for a version that is not the default', () => {
    expect(paletteClass('earth')).toBe('');
    expect(paletteClass('prism')).toBe('palette-prism');
  });
});

describe('the class <html> receives', () => {
  afterEach(() => {
    vi.doUnmock('@/lib/env');
    vi.resetModules();
  });

  async function classesWith(value: string | undefined): Promise<string[]> {
    vi.resetModules();
    vi.doMock('@/lib/env', () => ({ env: appEnvSchema.parse({ LELANEA_PALETTE: value }) }));
    const { brandFontVariables } = await import('@/app/fonts');
    return brandFontVariables.split(' ');
  }

  it.each([undefined, 'earth', 'nonsense'])('is the three fonts alone for %j', async (value) => {
    const classes = await classesWith(value);
    expect(classes).toHaveLength(3);
    expect(classes.join(' ')).not.toContain('palette');
  });

  it('carries the prism beside the fonts', async () => {
    const classes = await classesWith('prism');
    expect(classes).toHaveLength(4);
    expect(classes.at(-1)).toBe('palette-prism');
  });
});
