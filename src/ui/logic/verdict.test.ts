import { expect, test } from 'vitest';
import { conditionsOf } from './names';
import { compareWithBest, isNewBest, practiceNote } from './verdict';

const compare = (total: number, best: number): string =>
  compareWithBest(total, { total: best, level: 'easy', pace: 'calm' });

test('compares with the best result so far and names the help and the speed it was reached with', () => {
  expect(compare(240, 190)).toBe('New best! 50 more than 190 with Easy help at calm speed.');
  expect(compare(190, 190)).toBe('The same as your best, 190 with Easy help at calm speed.');
  expect(compare(140, 190)).toBe('50 below your best, 190 with Easy help at calm speed.');
  expect(compare(-60, 190)).toBe('Your best is still 190 with Easy help at calm speed.');
});

test('a score with rewinds is called practice wherever it is shown', () => {
  expect(practiceNote(null, [])).toBe('With rewinds it is practice, not a best score.');
  expect(practiceNote({ total: 190 }, [])).toBe(
    'With rewinds it is practice. Your best stays 190.',
  );
  const match = { level: 'easy', pace: 'calm' } as const;
  expect(conditionsOf(match)).toBe('Easy, calm speed');
  expect(conditionsOf({ ...match, rewinds: 1 })).toBe('Easy, calm speed, with 1 rewind');
  expect(conditionsOf({ ...match, rewinds: 2 })).toBe('Easy, calm speed, with 2 rewinds');
});

test('a step that a match lost by going back is named', () => {
  expect(practiceNote({ total: 190 }, ['Three trees in one match'])).toBe(
    'With rewinds it is practice, and "Three trees in one match" is not done.',
  );
  expect(practiceNote(null, ['Play without a penalty', 'Three trees in one match'])).toBe(
    'With rewinds it is practice, and "Play without a penalty" and "Three trees in one match" are not done.',
  );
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
