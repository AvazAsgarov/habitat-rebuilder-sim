/**
 * The characters of the points as distance fields: each texel says how far it is from the outline.
 * One small texture then gives sharp text with an even border at every size.
 */
import { DataTexture, LinearFilter, RedFormat } from 'three';

const CHARACTERS = '0123456789+\u2212';
/** The display face of the menus. Until it has arrived, a similar one stands in. */
const FACE = '"Barlow Condensed", "Arial Narrow", sans-serif';
/** Texels per em, and the size of one cell. */
const EM = 72;
const CELL_WIDTH = 64;
const CELL_HEIGHT = 88;
/** Largest distance that the texture can tell, in texels. */
const REACH = 12;

/** Size of a cell and the reach of its distances, in heights of the text. */
export const CELL = {
  width: CELL_WIDTH / EM,
  height: CELL_HEIGHT / EM,
  reach: REACH / EM,
} as const;

export class Glyphs {
  readonly texture = new DataTexture(
    new Uint8Array(CHARACTERS.length * CELL_WIDTH * CELL_HEIGHT),
    CHARACTERS.length * CELL_WIDTH,
    CELL_HEIGHT,
    RedFormat,
  );
  private readonly widths = new Map<string, number>();

  constructor() {
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.draw();
    // A font that cannot be loaded changes nothing.
    void document.fonts.load(`700 ${EM}px ${FACE}`, CHARACTERS).then(this.draw, () => undefined);
  }

  /** Width of one character, in heights of the text. */
  width(character: string): number {
    return this.widths.get(character) ?? 0.45;
  }

  /** Left edge of a character's cell, as a share of the texture. */
  place(character: string): number {
    return Math.max(0, CHARACTERS.indexOf(character)) / CHARACTERS.length;
  }

  readonly share = 1 / CHARACTERS.length;

  private readonly draw = (): void => {
    const canvas = document.createElement('canvas');
    canvas.width = CHARACTERS.length * CELL_WIDTH;
    canvas.height = CELL_HEIGHT;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.font = `700 ${EM}px ${FACE}`;
    context.textAlign = 'center';
    context.fillStyle = '#fff';
    // Digits have no parts below the line, so their middle is the middle of the cell.
    const { actualBoundingBoxAscent: ascent } = context.measureText('0');
    [...CHARACTERS].forEach((character, i) => {
      this.widths.set(character, context.measureText(character).width / EM);
      context.fillText(character, (i + 0.5) * CELL_WIDTH, (CELL_HEIGHT + ascent) / 2);
    });
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const cover = Float64Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3]! / 255);
    const outside = distances(cover, canvas.width);
    const inside = distances(
      cover.map((value) => 1 - value),
      canvas.width,
    );
    const texels = this.texture.image.data as Uint8Array;
    for (let i = 0; i < texels.length; i++) {
      const signed = Math.sqrt(inside[i]!) - Math.sqrt(outside[i]!);
      texels[i] = 128 + Math.max(-1, Math.min(1, signed / REACH)) * 127;
    }
    this.texture.needsUpdate = true;
  };
}

/** Squared distance of every texel to the nearest covered one (Felzenszwalb and Huttenlocher). */
function distances(cover: Float64Array, width: number): Float64Array {
  const height = cover.length / width;
  // A half covered texel on the edge lies half a texel closer.
  const grid = cover.map((value) => (value <= 0 ? FAR : Math.max(0, 0.5 - value) ** 2));
  for (let x = 0; x < width; x++) sweep(grid, x, width, height);
  for (let y = 0; y < height; y++) sweep(grid, y * width, 1, width);
  return grid;
}

const FAR = 1e9;

function sweep(grid: Float64Array, start: number, step: number, count: number): void {
  const line = Float64Array.from({ length: count }, (_, i) => grid[start + i * step]!);
  const lowest = new Int32Array(count);
  const border = new Float64Array(count + 1);
  const meet = (a: number, b: number): number =>
    (line[b]! + b * b - line[a]! - a * a) / (2 * (b - a));
  let last = 0;
  border[0] = -Infinity;
  border[1] = Infinity;
  for (let i = 1; i < count; i++) {
    let at = meet(lowest[last]!, i);
    while (at <= border[last]!) at = meet(lowest[--last]!, i);
    lowest[++last] = i;
    border[last] = at;
    border[last + 1] = Infinity;
  }
  for (let i = 0, k = 0; i < count; i++) {
    while (border[k + 1]! < i) k++;
    const near = lowest[k]!;
    grid[start + i * step] = (i - near) ** 2 + line[near]!;
  }
}
