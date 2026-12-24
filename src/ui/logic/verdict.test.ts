import { expect, test } from 'vitest';
import { compareWithBest } from './verdict';

const contest = { mode: 'Solo match', robot: 'Tree Lifter', pace: 'calm', treeValue: 90 } as const;
const compare = (total: number, best: number): string =>
  compareWithBest(total, { total: best, level: 'easy' }, contest);

test('compares with the best result so far and names the help it was reached with', () => {
  expect(compare(240, 190)).toBe('New best at calm speed! 50 more than 190 with Easy help.');
  expect(compare(190, 190)).toBe('The same as your best at calm speed, 190 with Easy help.');
  expect(compare(140, 190)).toBe('50 below your best at calm speed, 190 with Easy help.');
  expect(compare(-60, 190)).toBe('Your best at calm speed is still 190 with Easy help.');
  expect(compare(-50, -300)).toBe(
    'New best at calm speed! 250 more than \u2212300 with Easy help.',
  );
});

test('a first result is the first in this mode, with this robot, speed and tree value', () => {
  const text = compareWithBest(140, null, contest);
  expect(text).toContain(
    'first result in Solo match with Tree Lifter at calm speed, for 90 points',
  );
});
