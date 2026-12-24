/** The words on the mat as one texture that says where there is paint. */
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import type { Patch, Word } from './paint';

const WORDS: readonly Word[] = ['start', 'turn', 'finish'];
/** The display face of the menus. Until it has arrived, a similar one stands in. */
const FACE = '"Barlow Condensed", "Arial Narrow", sans-serif';
/** Texels: one row for each word, and below them a row that is all paint, for the tape. */
const WIDTH = 768;
const ROW = 240;
const SOLID = 48;
const HEIGHT = WORDS.length * ROW + SOLID;
const CAPITALS = 176;

/** A part of the texture, from its lower left to its upper right corner. */
export type Cut = readonly [left: number, bottom: number, right: number, top: number];

export class Stencil {
  private readonly canvas = document.createElement('canvas');
  readonly texture = new CanvasTexture(this.canvas);
  private readonly widths = new Map<Word, number>();

  constructor() {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.texture.generateMipmaps = true;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.magFilter = LinearFilter;
    this.draw();
    // A font that cannot be loaded changes nothing.
    void document.fonts.load(`700 ${CAPITALS}px ${FACE}`).then(this.draw, () => undefined);
  }

  /** Width of a word with capitals that are one metre high. */
  width(word: Word): number {
    return this.widths.get(word)! / CAPITALS;
  }

  cut(look: Patch['look']): Cut {
    const row = WORDS.findIndex((word) => word === look);
    // The middle of the row that is all paint.
    if (row < 0) return [0.4, SOLID / 2 / HEIGHT, 0.6, SOLID / 2 / HEIGHT];
    const half = this.widths.get(WORDS[row]!)! / 2 / WIDTH;
    const middle = 1 - ((row + 0.5) * ROW) / HEIGHT;
    const tall = CAPITALS / 2 / HEIGHT;
    return [0.5 - half, middle - tall, 0.5 + half, middle + tall];
  }

  private readonly draw = (): void => {
    const context = this.canvas.getContext('2d')!;
    context.fillStyle = '#000';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = '#fff';
    context.fillRect(0, WORDS.length * ROW, WIDTH, SOLID);
    context.textAlign = 'center';
    context.font = `700 100px ${FACE}`;
    const size = (100 * CAPITALS) / context.measureText('T').actualBoundingBoxAscent;
    context.font = `700 ${size}px ${FACE}`;
    WORDS.forEach((word, row) => {
      const text = word.toUpperCase();
      this.widths.set(word, context.measureText(text).width);
      context.fillText(text, WIDTH / 2, (row + 0.5) * ROW + CAPITALS / 2);
    });
    this.texture.needsUpdate = true;
  };
}
