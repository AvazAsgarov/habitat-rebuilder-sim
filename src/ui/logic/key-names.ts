/** What is printed on the keys, found from what they do. Every text about a key starts here. */
import { KEYS, PAGE_KEYS } from '../../control';
import type { Action } from '../../control/types';

/** "KeyW" is W, "ArrowUp" is up. */
const nameOf = (code: string): string =>
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Shift.*/, 'Shift')
    .replace('Escape', 'Esc')
    .replace(/^Arrow(.*)/, (_, name: string) => name.toLowerCase());

/** All keys for an action, the usual one first. */
export const keysFor = (action: Action): string[] => [
  ...new Set(
    Object.keys(KEYS)
      .filter((code) => KEYS[code] === action)
      .map(nameOf),
  ),
];

/** The key for an action; the first one where two do the same. */
export const keyFor = (action: Action): string => keysFor(action)[0]!;

/** The key for something that the page does itself. */
export const pageKey = (name: keyof typeof PAGE_KEYS): string => nameOf(PAGE_KEYS[name]);

/** "E, Q, R and F" */
export const inWords = (keys: readonly string[]): string =>
  new Intl.ListFormat('en-GB').format(keys);
