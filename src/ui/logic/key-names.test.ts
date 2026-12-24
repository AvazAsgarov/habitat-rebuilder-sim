import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { KEYS, PAGE_KEYS } from '../../control';
import { inWords, keyFor, keysFor, pageKey } from './key-names';

const DRIVE = ['forward', 'left', 'back', 'right'] as const;
const page = (Object.keys(PAGE_KEYS) as (keyof typeof PAGE_KEYS)[]).map(pageKey);

test('the names are those printed on the keys', () => {
  expect(DRIVE.map((action) => keysFor(action))).toEqual([
    ['W', 'up'],
    ['A', 'left'],
    ['S', 'down'],
    ['D', 'right'],
  ]);
  expect(keysFor('slow')).toEqual(['Shift']);
  expect(keyFor('grip')).toBe('Space');
  expect(keyFor('pose:place-cone')).toBe('6');
  expect(page).toEqual(['C', 'T', 'L', 'H', 'Esc']);
  expect(inWords(['E', 'Q', 'R', 'F'])).toBe('E, Q, R and F');
});

test('no key has two jobs', () => {
  for (const code of Object.values(PAGE_KEYS)) expect(KEYS[code]).toBeUndefined();
  expect(new Set(page).size).toBe(page.length);
});

/** The README is the one text about keys that is not made from them. */
test('the README lists every key, and no other', () => {
  const [, table = ''] = /## Keys\s+([^#]*?)\n\n/.exec(readFileSync('README.md', 'utf8')) ?? [];
  const listed = [...table.matchAll(/`([^`]+)`/g)].map(([, key]) => key!);
  const arrows = ['up', 'left', 'down', 'right'];
  const real = [...Object.values(KEYS).flatMap(keysFor), ...page];
  expect([...listed].sort()).toEqual(
    [...new Set(real)].filter((key) => !arrows.includes(key)).sort(),
  );
});
