import { expect, test } from 'vitest';
import { KEYS } from '../../control';
import { ARROWS, KEY_GROUPS, LETTERS } from './keys';

/** The label on a key for its code: "KeyW" is W, "ArrowUp" is up. */
const labelOf = (code: string): string =>
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Shift.*/, 'Shift')
    .replace(/^Arrow(.*)/, (_, name: string) => name.toLowerCase());

test('the key help shows every key that drives the robot, and no key that does not exist', () => {
  const shown = new Set<string>([
    ...LETTERS,
    ...ARROWS,
    ...Object.values(KEY_GROUPS).flatMap((group) => group.lines.flatMap((line) => line.keys)),
  ]);
  const real = new Set(Object.keys(KEYS).map(labelOf));
  const ofThePage = ['C', 'T', 'L', 'H', 'Esc'];
  expect([...shown].sort()).toEqual([...real, ...ofThePage].sort());
});
