/**
 * Where the keys lie on a keyboard. Two people find their keys by the place, not by the sign: some
 * of them have another sign in another country.
 */

export interface PlannedKey {
  /** KeyboardEvent.code */
  readonly code: string;
  /** From the left and the top edge, in widths of a usual key. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/** Keys from left to right, each with its width when that is not 1. */
type Row = readonly (string | readonly [code: string, width: number])[];

const letters = (signs: string): string[] => [...signs].map((sign) => `Key${sign}`);
const digits = (signs: string): string[] => [...signs].map((sign) => `Digit${sign}`);

const ROWS: readonly Row[] = [
  ['Backquote', ...digits('1234567890'), 'Minus', 'Equal', ['Backspace', 2]],
  [['Tab', 1.5], ...letters('QWERTYUIOP'), 'BracketLeft', 'BracketRight', ['Backslash', 1.5]],
  [['CapsLock', 1.75], ...letters('ASDFGHJKL'), 'Semicolon', 'Quote', ['Enter', 2.25]],
  [
    ...[['ShiftLeft', 2.25] as const, ...letters('ZXCVBNM')],
    ...['Comma', 'Period', 'Slash', ['ShiftRight', 2.75] as const],
  ],
  [
    ...[['ControlLeft', 1.25] as const, ['MetaLeft', 1.25] as const, ['AltLeft', 1.25] as const],
    ['Space', 6.25],
    ...[['AltRight', 1.25] as const, ['MetaRight', 1.25] as const],
    ...[['ContextMenu', 1.25] as const, ['ControlRight', 1.25] as const],
  ],
];

/** The arrows lie on their own, a little apart. */
const ARROWS_FROM = 15.35;
const ARROW_KEYS: readonly PlannedKey[] = [
  { code: 'ArrowUp', x: ARROWS_FROM + 1, y: 3, width: 1 },
  { code: 'ArrowLeft', x: ARROWS_FROM, y: 4, width: 1 },
  { code: 'ArrowDown', x: ARROWS_FROM + 1, y: 4, width: 1 },
  { code: 'ArrowRight', x: ARROWS_FROM + 2, y: 4, width: 1 },
];

export const KEYBOARD_SIZE = { width: ARROWS_FROM + 3, height: ROWS.length } as const;

function placeRow(row: Row, y: number): PlannedKey[] {
  let x = 0;
  return row.map((entry) => {
    const [code, width] = typeof entry === 'string' ? [entry, 1] : entry;
    const key = { code, x, y, width };
    x += width;
    return key;
  });
}

export const KEYBOARD: readonly PlannedKey[] = [...ROWS.flatMap(placeRow), ...ARROW_KEYS];
