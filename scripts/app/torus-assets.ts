/**
 * The part of the originals that is shown: the full height, less the empty
 * margin either side. Both layers are cut to it, which is what keeps the pulse
 * on the lines it lights.
 */
export const TORUS_BOX = { x: 160, y: 0, width: 1600, height: 1080 } as const;

const VIEW_BOX = 'viewBox="0 0 1920 1080"';

/** An original, cut to `TORUS_BOX`. */
export function cropTorus(svg: string): string {
  if (!svg.includes(VIEW_BOX)) throw new Error('torus assets: the artwork is not 1920 × 1080');
  const { x, y, width, height } = TORUS_BOX;
  // The size as well as the box: without one, a renderer may pick its own.
  return svg.replace(
    VIEW_BOX,
    `viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}"`
  );
}

/** The animated original with its picture taken out: the moving light alone. */
export function pulseLayer(svg: string): string {
  const picture = svg.indexOf('<g id="th-haze">');
  const pulse = svg.indexOf('<g id="th-pulse-light"');
  const metadata = svg.indexOf('<metadata>');
  if (picture < 0 || pulse < picture || metadata < pulse) {
    throw new Error('torus assets: the animated artwork is not laid out as expected');
  }
  const light = svg
    .slice(pulse, metadata)
    // Blended by the page instead, where the picture beneath it now is.
    .replace(' style="mix-blend-mode:screen"', '');
  return `${cropTorus(svg.slice(0, picture))}${light}</svg>\n`;
}

const PATH = /<path fill="#([0-9a-f]{6})"( opacity="([\d.]+)")? /g;
/** What the greyish darks turn towards: the lines' own rose-gold. */
const ROSE_GOLD = [190, 138, 118];

const luminance = ([r, g, b]: number[]) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * A colour for the pale page. Anything darker than `knee` is raised to between
 * `floor` and it, and the less colour it has, the more rose-gold it is given.
 */
function soften(hex: string, floor: number, knee: number, warmth: number): string {
  const colour = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const was = luminance(colour);
  const now = was >= knee ? was : floor + (knee - floor) * (was / knee);
  const chroma = Math.max(...colour) - Math.min(...colour);
  const warm = was >= 175 ? 0 : Math.max(0, Math.min(1, (75 - chroma) / 50)) * warmth;
  const gold = luminance(ROSE_GOLD);
  return colour
    .map((value, i) => (value - was + now) * (1 - warm) + (ROSE_GOLD[i] - gold + now) * warm)
    .map((value) => Math.max(0, Math.min(255, Math.round(value))))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * The still picture for a pale ground. The original is drawn for a dark one:
 * its lines are edged in near-black and sit on translucent brown shadows, which
 * dark mode swallows and light mode shows as a heavy outline. Here those are
 * raised to soft rose-gold and the smoky haze is left out. The figure and the
 * ribbons, already light and colourful, keep their colours.
 */
export function lightTorus(svg: string): string {
  const haze = svg.indexOf('<g id="th-haze">');
  const art = svg.indexOf('<g id="th-art">');
  if (haze < 0 || art < haze) {
    throw new Error('torus assets: the still artwork is not laid out as expected');
  }
  const lines = svg
    .slice(art)
    .replace(PATH, (_, fill: string, translucent?: string, opacity?: string) =>
      translucent
        ? `<path fill="#${soften(fill, 165, 190, 1)}" opacity="${(Number(opacity) * 0.6).toFixed(2)}" `
        : `<path fill="#${soften(fill, 138, 156, 0.9)}" `
    );
  return svg.slice(0, haze) + lines;
}
