import { describe, expect, test } from 'vitest';
import type { Situations, Stars } from './drill';
import { nextSituation, situationStars } from './situations';

const SITUATIONS: Situations = {
  prepared: ['a', 'b', 'c'].map((id, i) => ({ id, title: id, seed: i + 1 })),
  of: () => ({ id: 'new', title: 'new' }),
  explain: () => ({ why: '', choices: [] }),
};
const HOW = { modeId: 'x', robotId: 'r', pace: 'calm' } as const;
const run = (situation: string, mostStars: Stars, change = {}) => ({
  ...{ ...HOW, situation, mostStars },
  ...change,
});
const next = (runs: ReturnType<typeof run>[], after?: number) =>
  nextSituation(SITUATIONS, runs, HOW, after);

describe('the next situation', () => {
  test('is the first one for a beginner, and then one after the other', () => {
    expect(next([])).toBe(1);
    expect(next([run('a', 3)], 1)).toBe(2);
    expect(next([run('a', 3), run('b', 3)], 2)).toBe(3);
  });

  test('has the fewest stars', () => {
    expect(next([run('a', 2), run('b', 1), run('c', 2)])).toBe(2);
    expect(next([run('a', 3), run('b', 3), run('c', 2)])).toBe(3);
  });

  test('is never the one that was played just now', () => {
    expect(next([], 1)).toBe(2);
    expect(next([run('a', 0), run('b', 2), run('c', 3)], 1)).toBe(2);
  });

  test('is a new one when all others have three stars', () => {
    expect(next([run('a', 3), run('b', 3), run('c', 3)])).toBeNull();
    const oneIsLeft = [run('a', 1), run('b', 3), run('c', 3)];
    expect(next(oneIsLeft, 1)).toBeNull();
    expect(next(oneIsLeft, 1234)).toBe(1);
  });
});

test('stars belong to a robot, and to a speed where one is asked for', () => {
  const runs = [
    run('a', 1),
    run('a', 3, { pace: 'full' }),
    run('b', 3, { robotId: 'other' }),
    run('c', 2, { modeId: 'other' }),
  ];
  const { pace, ...robot } = HOW;
  expect(situationStars(SITUATIONS, runs, { ...robot, pace })).toEqual([1, 0, 0]);
  expect(situationStars(SITUATIONS, runs, robot)).toEqual([3, 0, 0]);
});
