/**
 * The characters of the signs as distance fields: each texel says how far it is from the outline.
 * One small texture then gives sharp text with an even border at every size.
 */
import { DataTexture, LinearFilter, RedFormat, type Texture } from 'three';
import { inPortions, type Steps } from '../steps';

/** The digits, the letters of the words on the cards and of the unit of the rules, and two signs. */
export const TICK = '\u2713';
export const TIMES = '\u00d7';
const CHARACTERS = `0123456789+\u2212YOUBTLREDm${TICK}${TIMES} `;
/** The display face of the menus. If it cannot be loaded, a similar one stands in. */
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

/** What the signs need to know about their characters. */
export interface Alphabet {
  readonly texture: Texture;
  /** Width of one character's cell, as a share of the texture. */
  readonly share: number;
  /** Width of one character, in heights of the text. */
  width(character: string): number;
  /** Left edge of a character's cell, as a share of the texture. */
  place(character: string): number;
}

export class Glyphs implements Alphabet {
  readonly texture = new DataTexture(
    new Uint8Array(CHARACTERS.length * CELL_WIDTH * CELL_HEIGHT),
    CHARACTERS.length * CELL_WIDTH,
    CELL_HEIGHT,
    RedFormat,
  );
  private readonly widths = new Map<string, number>();

  constructor() {
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    const draw = (): Promise<void> => inPortions(this.draw());
    void document.fonts.load(`700 ${EM}px ${FACE}`, CHARACTERS).then(draw, draw);
  }

  width(character: string): number {
    return this.widths.get(character) ?? 0.45;
  }

  place(character: string): number {
    return Math.max(0, CHARACTERS.indexOf(character)) / CHARACTERS.length;
  }

  readonly share = 1 / CHARACTERS.length;

  private *draw(): Steps<void> {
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
      if (character === TICK) return this.drawTick(context, (i + 0.5) * CELL_WIDTH);
      this.widths.set(character, context.measureText(character).width / EM);
      context.fillText(character, (i + 0.5) * CELL_WIDTH, (CELL_HEIGHT + ascent) / 2);
    });
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const cover = new Float64Array(data.length / 4);
    for (let i = 0; i < cover.length; i++) cover[i] = data[i * 4 + 3]! / 255;
    yield;
    const outside = yield* distances(cover, canvas.width);
    const inside = yield* distances(
      cover.map((value) => 1 - value),
      canvas.width,
    );
    const texels = this.texture.image.data as Uint8Array;
    for (let i = 0; i < texels.length; i++) {
      const signed = Math.sqrt(inside[i]!) - Math.sqrt(outside[i]!);
      texels[i] = 128 + Math.max(-1, Math.min(1, signed / REACH)) * 127;
    }
    this.texture.needsUpdate = true;
  }

  /** Drawn by hand: the display face has no tick, and every system would put in another one. */
  private drawTick(context: CanvasRenderingContext2D, x: number): void {
    const y = CELL_HEIGHT / 2;
    context.beginPath();
    context.moveTo(x - 0.24 * EM, y + 0.03 * EM);
    context.lineTo(x - 0.07 * EM, y + 0.21 * EM);
    context.lineTo(x + 0.25 * EM, y - 0.22 * EM);
    context.lineWidth = 0.14 * EM;
    context.strokeStyle = '#fff';
    context.stroke();
    this.widths.set(TICK, 0.66);
  }
}

/** Squared distance of every texel to the nearest covered one (Felzenszwalb and Huttenlocher). */
function* distances(cover: Float64Array, width: number): Steps<Float64Array> {
  const height = cover.length / width;
  // A half covered texel on the edge lies half a texel closer.
  const grid = cover.map((value) => (value <= 0 ? FAR : Math.max(0, 0.5 - value) ** 2));
  const desk = new Desk(Math.max(width, height));
  for (let x = 0; x < width; x++) {
    sweep(grid, x, width, height, desk);
    if (x % CELL_WIDTH === 0) yield;
  }
  for (let y = 0; y < height; y++) {
    sweep(grid, y * width, 1, width, desk);
    if (y % 4 === 0) yield;
  }
  return grid;
}

const FAR = 1e9;

/** What one sweep writes down. All of them share it: new memory for each takes most of the time. */
class Desk {
  readonly line: Float64Array;
  readonly lowest: Int32Array;
  readonly border: Float64Array;

  constructor(longest: number) {
    this.line = new Float64Array(longest);
    this.lowest = new Int32Array(longest);
    this.border = new Float64Array(longest + 1);
  }
}

function sweep(grid: Float64Array, start: number, step: number, count: number, desk: Desk): void {
  const { line, lowest, border } = desk;
  for (let i = 0; i < count; i++) line[i] = grid[start + i * step]!;
  const meet = (a: number, b: number): number =>
    (line[b]! + b * b - line[a]! - a * a) / (2 * (b - a));
  let last = 0;
  lowest[0] = 0;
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
