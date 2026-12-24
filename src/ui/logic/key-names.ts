/** What is printed on the keys, found from the actions they stand for. */
import { KEYS } from '../../control';
import type { Action } from '../../control/types';

/** "KeyW" is W, "ArrowUp" is up. */
const nameOf = (code: string): string =>
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Shift.*/, 'Shift')
    .replace(/^Arrow(.*)/, (_, name: string) => name.toLowerCase());

/** The key for an action; the first one where two do the same. */
export const keyFor = (action: Action): string =>
  nameOf(Object.keys(KEYS).find((code) => KEYS[code] === action)!);
