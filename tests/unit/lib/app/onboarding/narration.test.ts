/**
 * The narration's length is written in code, because it is shown before anything
 * is downloaded. Read here out of the file itself (f-introduction t-205).
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

import { INVITATION_NARRATION } from '@/lib/app/onboarding/narration';

const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const HZ = [44100, 48000, 32000];
const SAMPLES = 1152;

/** The seconds of sound in an MPEG-1 Layer III file, frame by frame. */
function secondsOf(file: Buffer): number {
  let at = 0;
  if (file.toString('latin1', 0, 3) === 'ID3') {
    at = 10 + ((file[6] << 21) | (file[7] << 14) | (file[8] << 7) | file[9]);
  }
  let seconds = 0;
  // 0xFFFA or 0xFFFB opens a frame.
  while (at + 4 <= file.length && file[at] === 0xff && (file[at + 1] & 0xfe) === 0xfa) {
    const hz = HZ[(file[at + 2] >> 2) & 3];
    const bytes = Math.floor((SAMPLES / 8) * ((KBPS[file[at + 2] >> 4] * 1000) / hz));
    at += bytes + ((file[at + 2] >> 1) & 1);
    seconds += SAMPLES / hz;
  }
  return seconds;
}

it('says how long the file in public/ really is', () => {
  const file = readFileSync(path.join(process.cwd(), 'public', INVITATION_NARRATION.src));
  expect(Math.floor(secondsOf(file))).toBe(INVITATION_NARRATION.seconds);
});
