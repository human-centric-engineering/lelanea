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
