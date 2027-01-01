/**
 * Cut the torus artwork into the files the site serves.
 *
 *   npm run torus:assets
 *
 * The designer's originals are kept whole in `.context/app/planning/design/torus/`.
 * They are large (about 2 MB each), and the animated one redraws thousands of
 * shapes for a pulse that touches few of them. Its picture is the still file's,
 * shape for shape, so this splits it in two: the picture, as an image the
 * browser can be sent at the size it needs, and the pulse, as an SVG laid over
 * it (`components/app/ui/torus-figure.tsx`). Run it again if the originals change.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import sharp from 'sharp';

import { TORUS_BOX, cropTorus, pulseLayer } from '@/scripts/app/torus-assets';

const SOURCE = '.context/app/planning/design/torus';

async function main() {
  const root = process.cwd();
  const source = (file: string) => readFileSync(path.join(root, SOURCE, file), 'utf8');
  const out = (file: string) => path.join(root, 'public', 'torus', file);
  mkdirSync(path.join(root, 'public', 'torus'), { recursive: true });

  writeFileSync(out('torus-pulse.svg'), pulseLayer(source('torus-human-animated.svg')));

  const still = Buffer.from(cropTorus(source('torus-human-static.svg')));
  const at = (width: number) =>
    sharp(still, { density: (72 * width) / TORUS_BOX.width, unlimited: true }).resize(width);
  // Twice the widest it is shown; `next/image` cuts the smaller ones from it.
  await at(2000).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(out('torus-still.webp'));
  // The social card's renderer reads neither WebP nor an SVG this size.
  await at(960).png({ compressionLevel: 9, palette: true }).toFile(out('torus-card.png'));

  console.log(
    'torus assets written: public/torus/{torus-pulse.svg,torus-still.webp,torus-card.png}'
  );
}

void main();
