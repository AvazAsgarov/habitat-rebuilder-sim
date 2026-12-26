import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { KEYS, PAGE_KEYS } from '../../control';
import { keyFor, keysFor, pageKey } from './key-names';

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
  expect(page).toEqual(['C', 'T', 'L', 'H', 'Esc', 'V', 'Backspace', 'M']);
});

test('no key has two jobs', () => {
  for (const code of Object.values(PAGE_KEYS)) expect(KEYS[code]).toBeUndefined();
  expect(new Set(page).size).toBe(page.length);
});

/** The README is the one text about keys that is not made from them. */
const README = readFileSync('README.md', 'utf8');
/** Every key that a text writes as `code`. */
const keysIn = (text: string): string[] =>
  [...text.matchAll(/`([A-Z\d]|Space|Shift|Esc|Backspace)`/g)].map(([, key]) => key!);

test('the README names no key that the game does not have', () => {
  const real = [...Object.values(KEYS).flatMap(keysFor), ...page];
  const named = keysIn(README);
  expect(named).not.toEqual([]);
  expect(named.filter((key) => !real.includes(key))).toEqual([]);
});

test('the README tells the right keys for a first tree', () => {
  const [, chapter = ''] = /## Your first tree\n([^]*?)\n## /.exec(README) ?? [];
  const steps = chapter.split('\n').filter((line) => /^\d\. /.test(line));
  const does = (key: string) => Object.values(KEYS).find((action) => keysFor(action).includes(key));
  expect(steps.map((step) => keysIn(step).map(does))).toEqual([
    ['pose:pickup-block', 'grip', 'pose:carry'],
    ['pose:place-1', 'grip', 'pose:carry'],
    ['pose:place-2'],
    ['pose:pickup-cone', 'pose:place-cone'],
  ]);
});
