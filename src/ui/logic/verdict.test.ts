import { expect, test } from 'vitest';
import { compareWithBest } from './verdict';

const contest = { mode: 'Solo match', robot: 'Tree Lifter', treeValue: 90 } as const;
const compare = (total: number, best: number): string =>
  compareWithBest(total, { total: best, level: 'easy', pace: 'calm' }, contest);

test('compares with the best result so far and names the help and the speed it was reached with', () => {
  expect(compare(240, 190)).toBe('New best! 50 more than 190 with Easy help at calm speed.');
  expect(compare(190, 190)).toBe('The same as your best, 190 with Easy help at calm speed.');
  expect(compare(140, 190)).toBe('50 below your best, 190 with Easy help at calm speed.');
  expect(compare(-60, 190)).toBe('Your best is still 190 with Easy help at calm speed.');
  expect(compare(-50, -300)).toBe(
    'New best! 250 more than \u2212300 with Easy help at calm speed.',
  );
});

test('a first result is the first in this mode, with this robot and this tree value', () => {
  const text = compareWithBest(140, null, contest);
  expect(text).toContain('first result in Solo match with Tree Lifter at 90 points');
});
