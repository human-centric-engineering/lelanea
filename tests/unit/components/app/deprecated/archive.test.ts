/**
 * The archive stays an archive: nothing live may import the retired lotus, and
 * none of its images may drift back into `public/`, where they would ship.
 *
 * @see components/app/deprecated/lotus/README.md
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const root = process.cwd();

function files(dir: string): string[] {
  return readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' }).map((file) =>
    path.join(dir, file)
  );
}

describe('the retired lotus', () => {
  it('is imported by nothing that is live', () => {
    const live = ['app', 'components', 'lib', 'emails']
      .flatMap(files)
      .filter((file) => /\.(tsx?|css)$/.test(file) && !file.includes('deprecated'));
    // Without this an empty scan would pass.
    expect(live).toContain('app/(public)/page.tsx');

    const importers = live.filter((file) =>
      /(?:from|import|import\()\s*'@\/components\/app\/deprecated\//.test(
        readFileSync(path.join(root, file), 'utf8')
      )
    );
    expect(importers).toEqual([]);
  });

  it('has left nothing in public/', () => {
    expect(files('public').filter((file) => /lotus/i.test(file))).toEqual([]);
  });
});
