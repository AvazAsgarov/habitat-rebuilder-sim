import { expect, test } from 'vitest';
import { compareWithBest, isNewBest } from './verdict';

const compare = (total: number, best: number): string =>
  compareWithBest(total, { total: best, level: 'easy', pace: 'calm' });

test('compares with the best result so far and names the help and the speed it was reached with', () => {
  expect(compare(240, 190)).toBe('New best! 50 more than 190 with Easy help at calm speed.');
  expect(compare(190, 190)).toBe('The same as your best, 190 with Easy help at calm speed.');
  expect(compare(140, 190)).toBe('50 below your best, 190 with Easy help at calm speed.');
  expect(compare(-60, 190)).toBe('Your best is still 190 with Easy help at calm speed.');
});

test('a score of 0 or less is nothing to celebrate, even when it was worse before', () => {
  for (const total of [-50, 0]) {
    expect(isNewBest(total, { total: -300 })).toBe(false);
    expect(compare(total, -300)).toBe(
      `${total + 300} more than your best, \u2212300 with Easy help at calm speed.`,
    );
  }
  expect(isNewBest(10, { total: -300 })).toBe(true);
  expect(isNewBest(10, { total: 10 })).toBe(false);
  expect(isNewBest(10, null)).toBe(false);
});
