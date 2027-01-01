/**
 * Where `npm run lotus:assets` writes: the archive, and nowhere else. The lotus
 * is retired (t-210), and its generator used to write the live favicon.
 *
 * @see scripts/app/deprecated/render-lotus-assets.ts
 */
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

const { writeFileSync, toFile, logged } = vi.hoisted(() => ({
  writeFileSync: vi.fn(),
  toFile: vi.fn().mockResolvedValue(undefined),
  logged: vi.fn(),
}));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, writeFileSync };
});

// Every sharp call chains to a PNG buffer or a file; the image itself is not
// what this test is about.
vi.mock('sharp', () => {
  const chain = {
    resize: () => chain,
    png: () => chain,
    flatten: () => chain,
    toBuffer: () => Promise.resolve(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
    toFile,
  };
  return { default: () => chain };
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function run(): Promise<string[]> {
  vi.spyOn(console, 'log').mockImplementation(logged);
  await import('@/scripts/app/deprecated/render-lotus-assets');
  // The real frame and asset generation runs here; give a loaded CI shard room.
  // A throw inside the script surfaces as an unhandled rejection beside this.
  await vi.waitFor(() => expect(logged).toHaveBeenCalled(), { timeout: 15_000 });
  const root = process.cwd();
  return [
    ...writeFileSync.mock.calls.map(([file]) => path.relative(root, String(file))),
    ...toFile.mock.calls.map(([file]) => path.relative(root, String(file))),
  ];
}

describe('npm run lotus:assets', () => {
  it(
    'writes only to its archive, never over the live icons or public/',
    { timeout: 20_000 },
    async () => {
      const written = await run();

      expect(written).toContain('components/app/deprecated/lotus/assets/icons/favicon.ico');
      expect(
        written.filter((file) => !file.startsWith('components/app/deprecated/lotus/'))
      ).toEqual([]);

      // The ICO is a real container: three PNG entries, 16/32/48.
      const ico = writeFileSync.mock.calls.find(([file]) =>
        String(file).endsWith(path.join('icons', 'favicon.ico'))
      )?.[1] as Buffer;
      expect(ico.readUInt16LE(4)).toBe(3);
      expect([ico[6], ico[22], ico[38]]).toEqual([16, 32, 48]);
    }
  );
});
