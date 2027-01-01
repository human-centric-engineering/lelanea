/**
 * The served torus is the designer's original, cut in two. Changing an original
 * without running `npm run torus:assets` fails here.
 *
 * @see scripts/app/torus-assets.ts
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { BRAND } from '@/lib/brand';
import manifest from '@/app/manifest';
import { TORUS_BOX, cropTorus, lightTorus, pulseLayer } from '@/scripts/app/torus-assets';

const read = (file: string) => readFileSync(path.join(process.cwd(), file));
const SOURCE = '.context/app/planning/design/torus';
const animated = read(`${SOURCE}/torus-human-animated.svg`).toString('utf8');
const still = read(`${SOURCE}/torus-human-static.svg`).toString('utf8');

const pngSize = (file: string) => {
  const png = read(file);
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

describe('the torus assets', () => {
  it('serves the pulse the animated original has', () => {
    expect(read('public/torus/torus-pulse.svg').toString('utf8')).toBe(pulseLayer(animated));
  });

  it('can part the pulse from the picture, because the picture is the still file’s', () => {
    const picture = animated.slice(
      animated.indexOf('<g id="th-haze">'),
      animated.indexOf('<g id="th-pulse-light"')
    );
    expect(picture.length).toBeGreaterThan(1_000_000);
    expect(still.includes(picture)).toBe(true);
  });

  it('cuts both layers to one box, in the shape the page gives them', () => {
    const box = `viewBox="${TORUS_BOX.x} ${TORUS_BOX.y} ${TORUS_BOX.width} ${TORUS_BOX.height}"`;
    expect(cropTorus(still).slice(0, 400)).toContain(box);
    expect(pulseLayer(animated).slice(0, 400)).toContain(box);
    expect(read('components/app/ui/torus-figure.module.css').toString('utf8')).toContain(
      `aspect-ratio: ${TORUS_BOX.width} / ${TORUS_BOX.height}`
    );
    expect(pngSize('public/torus/torus-card.png')).toEqual([960, 648]);
  });

  it('has no dark line left in the picture for the pale page, and every shape still there', () => {
    const fills = (svg: string) =>
      [...svg.slice(svg.indexOf('<g id="th-art">')).matchAll(/fill="#([0-9a-f]{6})"/g)].map(
        ([, hex]) => {
          const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
          return 0.299 * r + 0.587 * g + 0.114 * b;
        }
      );
    const before = fills(still);
    const after = fills(lightTorus(still));
    expect(Math.min(...before)).toBeLessThan(60);
    expect(Math.min(...after)).toBeGreaterThan(130);
    expect(after).toHaveLength(before.length);
  });

  it('refuses artwork it does not recognise, rather than cutting it wrongly', () => {
    expect(() => cropTorus('<svg viewBox="0 0 10 10"/>')).toThrow(/not 1920 × 1080/);
    expect(() => lightTorus('<svg/>')).toThrow(/not laid out/);
    expect(() => pulseLayer('<svg viewBox="0 0 1920 1080"/>')).toThrow(/not laid out/);
  });
});

describe('the icons', () => {
  it.each([
    ['app/icon.svg', 'favicon.svg'],
    ['app/favicon.ico', 'favicon.ico'],
    ['app/apple-icon.png', 'apple-touch-icon.png'],
    ['public/icon-192.png', 'icon-192.png'],
    ['public/icon-512.png', 'icon-512.png'],
    ['public/icon-maskable-512.png', 'icon-maskable-512.png'],
    ['public/torus/brand-mark.svg', 'favicon.svg'],
    ['public/torus/brand-mark-large.svg', 'icon-large.svg'],
  ])('%s is the one supplied (divergence row 13)', (served, supplied) => {
    expect(read(served).equals(read(`${SOURCE}/rosette-favicon/${supplied}`))).toBe(true);
  });

  it('lists icons in the manifest that exist at the size it gives', () => {
    const { name, icons = [] } = manifest();
    expect(name).toBe(BRAND.name);
    expect(icons).toHaveLength(3);
    for (const { src, sizes } of icons) {
      expect(pngSize(`public${src}`).join('x')).toBe(sizes);
    }
  });
});
