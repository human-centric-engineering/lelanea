/**
 * The baked lotus — every still copy of the mark — is what the model and the
 * tokens produce TODAY. Retinting a `--color-lotus-*` token or changing the
 * model without re-running `npm run lotus:assets` fails here, rather than
 * shipping a site whose marks, favicon and social card are a different flower
 * from the one that opens.
 *
 * @see scripts/app/deprecated/lotus-assets.tsx
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { emailLotusSize } from '@/components/app/deprecated/lotus/lotus-sizes';
import { lightTokens, lotusAssets, lotusFramesSource } from '@/scripts/app/deprecated/lotus-assets';

const ICONS = 'components/app/deprecated/lotus/assets/icons';

const root = process.cwd();
const stylesheet = readFileSync(path.join(root, 'app', 'brand-theme.css'), 'utf8');
const assets = lotusAssets(stylesheet);

const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string) {
  const buf = readFileSync(path.join(root, file));
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe('the baked lotus', () => {
  it.each([
    'components/app/deprecated/lotus/assets/lotus-mark.svg',
    'components/app/deprecated/lotus/assets/lotus-bloom.svg',
    'components/app/deprecated/lotus/assets/lotus-glyph.svg',
    'components/app/deprecated/lotus/assets/lotus-anim-bud.svg',
    'components/app/deprecated/lotus/assets/lotus-anim-bud-water.svg',
    'components/app/deprecated/lotus/assets/lotus-anim-open.svg',
    'components/app/deprecated/lotus/assets/lotus-anim-open-water.svg',
    'components/app/deprecated/lotus/assets/icons/icon.svg',
  ] as const)('%s is up to date — run `npm run lotus:assets`', (file) => {
    expect(read(file)).toBe(assets[file]);
  });

  it('components/app/deprecated/lotus/lotus-frames.ts is the measured frames — run `npm run lotus:assets`', () => {
    expect(read('components/app/deprecated/lotus/lotus-frames.ts')).toBe(lotusFramesSource());
  });

  it('keeps the archived favicon as the 16/32/48 lotus', () => {
    // The three PNG entries the generator writes. ICONDIR: count at 4, then 16-byte entries from 6.
    const buf = readFileSync(path.join(root, ICONS, 'favicon.ico'));
    const count = buf.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => buf[6 + i * 16]);
    expect(sizes).toEqual([16, 32, 48]);
    expect(buf.subarray(buf.readUInt32LE(6 + 12), buf.readUInt32LE(6 + 12) + 4)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47])
    );
  });

  it('bakes literal colours, which a favicon, Satori and email can all read', () => {
    for (const svg of Object.values(assets)) {
      expect(svg).not.toContain('var(');
      expect(svg).not.toContain('color-mix');
    }
  });

  it('bakes the colours from the tokens, so retinting one moves the mark', () => {
    const retinted = stylesheet.replace(
      /--color-lotus-petal-outer:\s*#[0-9a-f]+;/i,
      '--color-lotus-petal-outer: #ff0000;'
    );
    expect(retinted).not.toBe(stylesheet);
    expect(lotusAssets(retinted)['components/app/deprecated/lotus/assets/lotus-mark.svg']).not.toBe(
      assets['components/app/deprecated/lotus/assets/lotus-mark.svg']
    );
  });

  it('refuses to bake when a lotus token is missing, rather than baking black', () => {
    const without = stylesheet.replace(/--color-lotus-pad:[^;]+;/, '');
    expect(() => lotusAssets(without)).toThrow(/--color-lotus-pad is not a colour/);
  });

  it('refuses to bake the apple icon without the ground it sits on', () => {
    const without = stylesheet.replaceAll(/--color-ground:[^;]+;/g, '');
    expect(() => lotusAssets(without)).toThrow(/--color-ground missing/);
  });

  it('reads the light value of each token, which comes first in the file', () => {
    const tokens = lightTokens(stylesheet);
    expect(tokens.get('--color-lotus-petal-outer')).toBe('#55609a');
    expect(tokens.get('--color-lotus-pad')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('rasterises the email header at twice its display size', () => {
    const shown = emailLotusSize();
    const png = pngSize('components/app/deprecated/lotus/assets/lotus-mark.png');
    expect(Math.abs(png.width - shown.width * 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(png.height - shown.height * 2)).toBeLessThanOrEqual(1);
  });

  it('rasterises the apple touch icon at 180 × 180', () => {
    expect(pngSize(`${ICONS}/apple-icon.png`)).toEqual({ width: 180, height: 180 });
  });
});
