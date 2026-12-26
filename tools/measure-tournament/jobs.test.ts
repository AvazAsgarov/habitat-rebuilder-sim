import { expect, test } from 'vitest';
import type { BookedMatch } from '../../src/modes/tournament/match-book';
import { bookOf, ENOUGH, jobsFor, partOf } from './jobs';

const all = jobsFor(ENOUGH);
const played = all.map((job, i): BookedMatch => ({ ...job, points: [i, -i], trees: [1, 0] }));
const head = { commit: 'abc', isTrial: false };

test('every two teams play each other equally often, and each is as often red as blue', () => {
  const sides = new Map<string, number>();
  for (const { teams } of all) sides.set(teams.join(), (sides.get(teams.join()) ?? 0) + 1);
  // 9 teams make 36 pairs, and each pair stands here in both orders.
  expect(sides.size).toBe(72);
  expect(new Set(sides.values())).toEqual(new Set([ENOUGH / 2]));
});

test('the parts of nine computers are all matches, each once', () => {
  const parts = Array.from({ length: 9 }, (_, i) => partOf(all, `${i + 1}/9`));
  expect(new Set(parts.flat())).toEqual(new Set(all));
  expect(parts.flat()).toHaveLength(all.length);
  expect(() => partOf(all, '10/9')).toThrow('There is no part');
});

test('the book has the order of the jobs, whichever computer was the first one', () => {
  expect(bookOf([...played].reverse(), head)).toMatchObject({ ...head, matches: played });
});

test('a match that nobody played is an error, and too few matches are a trial', () => {
  expect(() => bookOf(played.slice(1), head)).toThrow('These were not played: birch,willow 1');
  const few = played.filter(({ seed }) => seed <= 2);
  expect(bookOf(few, head).isTrial).toBe(true);
});
