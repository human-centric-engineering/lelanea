/**
 * What `npm run torus:assets` writes, and from which drawing: a light picture
 * and a dark one that come out the same would put the outline back.
 *
 * @see scripts/app/render-torus-assets.ts
 */
import path from 'node:path';

import { expect, it, vi } from 'vitest';

const { writeFileSync, files, logged } = vi.hoisted(() => ({
  writeFileSync: vi.fn(),
  files: new Map<string, { drawing: string; width: number }>(),
  logged: vi.fn(),
}));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, writeFileSync, mkdirSync: vi.fn() };
});

// The image itself is not what this is about: only what goes in, and where to.
vi.mock('sharp', () => ({
  default: (input: Buffer) => {
    let width = 0;
    const chain = {
      resize: (to: number) => {
        width = to;
        return chain;
      },
      webp: () => chain,
      png: () => chain,
      toFile: (file: string) => {
        files.set(path.basename(file), { drawing: input.toString('utf8'), width });
        return Promise.resolve();
      },
    };
    return chain;
  },
}));

it('writes the pulse, a picture for each theme, and the light one for the social card', async () => {
  vi.spyOn(console, 'log').mockImplementation(logged);
  await import('@/scripts/app/render-torus-assets');
  await vi.waitFor(() => expect(logged).toHaveBeenCalled(), { timeout: 15_000 });

  const [[pulse, svg]] = writeFileSync.mock.calls;
  expect(path.relative(process.cwd(), String(pulse))).toBe('public/torus/torus-pulse.svg');
  expect(svg).toContain('th-pulse-light');

  const dark = files.get('torus-still-dark.webp');
  const light = files.get('torus-still-light.webp');
  const card = files.get('torus-card.png');
  expect(files.size).toBe(3);
  expect(dark?.drawing).toContain('th-haze');
  expect(light?.drawing).not.toContain('<g id="th-haze">');
  expect(card?.drawing).toBe(light?.drawing);
  expect([dark?.width, light?.width, card?.width]).toEqual([2000, 2000, 960]);
}, 20_000);
