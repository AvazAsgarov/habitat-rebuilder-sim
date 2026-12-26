/** The keyboard as a drawing: whose key is where, what it does, and which ones are down. */
import { KEYBOARD, KEYBOARD_SIZE, type PlannedKey } from '../logic/keyboard-plan';
import type { Direction, KeyGroupLabel, KeyZones } from '../logic/key-zones';
import { nameOf } from '../logic/key-names';
import { svg } from './dom';

/** One key is this wide, so that all numbers in the drawing stay whole. */
const UNIT = 40;
const GAP = 3;
/** Above the digits stands what they do. */
const LABELS = 22;
const MARGIN = 2;

const ARROWS: Record<Direction, string> = {
  up: 'M0 5V-5M-4-1 0-5 4-1',
  down: 'M0-5V5M-4 1 0 5 4 1',
  left: 'M5 0H-5M-1-4-5 0-1 4',
  right: 'M-5 0H5M1-4 5 0 1 4',
};

const PLACES = new Map(KEYBOARD.map((key) => [key.code, key]));

export interface KeyboardDrawing {
  readonly element: SVGSVGElement;
  /** Paints the keys of both people. */
  show(zones: KeyZones): void;
  /** Keys that somebody should hold now. Without them all keys look the same. */
  ask(codes: readonly string[]): void;
  /** Keys that arrive now. */
  light(codes: readonly string[]): void;
  /** Keys that never arrived. */
  miss(codes: readonly string[]): void;
}

/** `spoken`: what the drawing shows, for a screen reader. */
export function createKeyboard(spoken: string): KeyboardDrawing {
  const width = KEYBOARD_SIZE.width * UNIT + 2 * MARGIN;
  const height = KEYBOARD_SIZE.height * UNIT + LABELS + MARGIN;
  const element = svg(
    `<svg class="keyboard" viewBox="${-MARGIN} ${-LABELS} ${width} ${height}" role="img" aria-label="${spoken}">
      <g class="keyboard-keys">${KEYBOARD.map(shapeOf).join('')}</g><g class="keyboard-labels"></g></svg>`,
  );
  const keys = new Map(
    [...element.querySelectorAll<SVGGElement>('[data-code]')].map((key) => [
      key.dataset.code!,
      key,
    ]),
  );
  const labels = element.querySelector('.keyboard-labels')!;
  const mark = (name: string, codes: readonly string[]): void => {
    for (const [code, key] of keys) key.classList.toggle(name, codes.includes(code));
  };

  return {
    element,
    show({ uses, labels: groups }) {
      for (const [code, key] of keys) {
        const use = uses.get(code);
        key.dataset.owner = use?.owner ?? '';
        const inside = key.querySelector('.key-face')!;
        const { width: keyWidth } = PLACES.get(code)!;
        inside.innerHTML = use ? faceOf(code, keyWidth, use) : '';
      }
      labels.innerHTML = groups.map(labelOf).join('');
    },
    ask(codes) {
      element.classList.toggle('is-asking', codes.length > 0);
      mark('is-asked', codes);
    },
    light: (codes) => mark('is-down', codes),
    miss: (codes) => mark('is-lost', codes),
  };
}

const shapeOf = ({ code, x, y, width }: PlannedKey): string =>
  `<g data-code="${code}" transform="translate(${x * UNIT} ${y * UNIT})">
    <rect class="key-side" x="${GAP / 2}" y="${GAP / 2}" width="${width * UNIT - GAP}" height="${UNIT - GAP}" rx="5"/>
    <rect class="key-top" x="${GAP / 2}" y="${GAP / 2}" width="${width * UNIT - GAP}" height="${UNIT - GAP - 4}" rx="5"/>
    <g class="key-face"></g></g>`;

const WIDE = 1.5;

function faceOf(
  code: string,
  width: number,
  { caption, direction }: { readonly caption: string; readonly direction?: Direction },
): string {
  const middle = (width * UNIT) / 2;
  const arrow = (x: number, y: number, size: number, way = direction!): string =>
    `<path class="key-arrow" transform="translate(${x} ${y}) scale(${size})" d="${ARROWS[way]}"/>`;
  const word = (text: string, y: number, look = 'key-word'): string =>
    `<text class="${look}" x="${middle}" y="${y}">${escape(text)}</text>`;
  // A wide key has its name on it in real life, so what it does is enough.
  if (width >= WIDE) return word(caption, 23, 'key-word is-large');
  const sign = nameOf(code);
  if (code.startsWith('Arrow')) {
    // Without a direction of its own, such as for the camera, the key shows its sign.
    const way = direction ?? (sign as Direction);
    return caption ? arrow(middle, 12, 1, way) + word(caption, 31) : arrow(middle, 18, 1.4, way);
  }
  if (caption) {
    // The direction stands beside the sign.
    const at = direction ? middle - 7 : middle;
    return (
      `<text class="key-sign" x="${at}" y="18">${escape(sign)}</text>` +
      (direction ? arrow(middle + 9, 12, 0.75) : '') +
      word(caption, 31)
    );
  }
  if (direction) {
    return `<text class="key-sign is-large" x="${middle - 6}" y="25">${escape(sign)}</text>${arrow(middle + 9, 18, 0.8)}`;
  }
  return `<text class="key-sign is-large" x="${middle}" y="25">${escape(sign)}</text>`;
}

function labelOf({ owner, codes, text }: KeyGroupLabel): string {
  const places = codes.map((code) => PLACES.get(code)!);
  const from = Math.min(...places.map(({ x }) => x)) * UNIT + GAP;
  const to = Math.max(...places.map(({ x, width }) => x + width)) * UNIT - GAP;
  return (
    `<g data-owner="${owner}"><path d="M${from} -2v-3H${to}v3"/>` +
    `<text x="${(from + to) / 2}" y="-9">${text}</text></g>`
  );
}

const escape = (sign: string): string => sign.replace(/&/g, '&amp;').replace(/</g, '&lt;');
