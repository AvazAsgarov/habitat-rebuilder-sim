import { describe, expect, test } from 'vitest';
import { getMode, MODES, type Driven, type ModeDefinition } from '../../modes';
import { PACES, type BestRun } from '../../progress';
import { EDITION } from '../../replay';
import { ROBOTS } from '../../robots';
import {
  bestText,
  compareRuns,
  describeGap,
  formatRunning,
  limitFor,
  nextStar,
  runFacts,
  starGoal,
  starsInReach,
  starSum,
} from './drill';
import { bestRun } from './testing';

const ANY: Driven = { robotId: 'any', pace: 'calm' };
const TIME = { label: 'Time', unit: 's', better: 'lower' } as const;
const ROOM = { label: 'Smallest room', unit: 'mm', better: 'higher' } as const;
const createJudge = () => {
  throw new Error('Nobody plays here.');
};
const race = { measure: TIME, targets: () => [11.3, 10.5, 9.7] as const, createJudge };
const room = { measure: ROOM, targets: () => [23, 27, 31] as const, createJudge };

describe('what to try after a run', () => {
  const after = (stars: 0 | 1 | 2 | 3, mostStars: 0 | 1 | 2 | 3) =>
    nextStar(race, ANY, { stars, mostStars, toBeat: 9.41 });

  test('is a star that the player does not have yet', () => {
    expect(after(0, 0)).toEqual({ title: 'Next star', text: '11.3 s or less' });
    expect(after(1, 0)).toEqual({ title: 'Next star', text: '10.5 s or less' });
    expect(after(0, 2)).toEqual({ title: 'Next star', text: '9.7 s or less' });
    expect(after(2, 1)).toEqual({ title: 'Next star', text: '9.7 s or less' });
  });

  test('is the own best run when there is no star left, or all three once more', () => {
    expect(after(3, 1)).toEqual({ title: 'All three stars', text: 'Now beat 9.41 s.' });
    expect(after(3, 3)).toEqual({ title: 'All three stars', text: 'Now beat 9.41 s.' });
    expect(after(1, 3)).toEqual({ title: 'Three stars again', text: '9.7 s or less' });
  });
});

test('a drill or a robot that is still being built has no star, and says why', () => {
  const unknown = { ...race, targets: () => [NaN, NaN, NaN] as const };
  expect(starsInReach(unknown, ANY, 5)).toBe(0);
  expect(limitFor(unknown, ANY, 3)).toBe('not measured yet');
  expect(starGoal(unknown, ANY, 1)).toBe('not measured yet');
});

describe('the stars during a run', () => {
  test('are all in reach at first, and go out one by one', () => {
    const left = (drill: typeof race | typeof room, values: (number | null)[]) =>
      values.map((value) => starsInReach(drill, ANY, value));
    expect(left(race, [null, 0, 9.7, 9.71, 10.51, 11.31])).toEqual([3, 3, 3, 2, 1, 0]);
    expect(left(room, [null, 40, 31, 30.9, 26, 22])).toEqual([3, 3, 3, 2, 1, 0]);
  });

  test('come with the value that keeps them', () => {
    expect([3, 2, 1, 0].map((stars) => limitFor(race, ANY, stars as 0 | 1 | 2 | 3))).toEqual([
      'until 9.7 s',
      'until 10.5 s',
      'until 11.3 s',
      '',
    ]);
    expect(limitFor(room, ANY, 2)).toBe('from 27 mm');
  });

  // Where every situation has its own stars, the board does not show them.
  const drills = MODES.filter(({ drill }) => drill && !drill.situations).map(
    (mode) => [mode.title, mode] as const,
  );
  test.each<readonly [string, ModeDefinition]>(drills)(
    'in %s every robot has targets that get harder, at every speed',
    (_, { drill }) => {
      for (const { id } of ROBOTS) {
        for (const pace of PACES) {
          const driven = { robotId: id, pace };
          const stars = drill!
            .targets(driven)
            .map((target) => starsInReach(drill!, driven, target));
          expect(stars).toEqual([1, 2, 3]);
        }
      }
    },
  );
});

test('a running time shows tenths and never looks better than it is', () => {
  expect(formatRunning(9.7, 's')).toBe('9.7');
  expect(formatRunning(9.701, 's')).toBe('9.8');
  expect(formatRunning(0, 's')).toBe('0.0');
  expect(formatRunning(27.9, 'mm')).toBe('27');
});

test('the gap to the best run has a side and a size', () => {
  expect(describeGap(-0.42)).toEqual({ side: 'ahead', text: '0.4 s ahead' });
  expect(describeGap(1.25)).toEqual({ side: 'behind', text: '1.3 s behind' });
  expect(describeGap(0.04)).toEqual({ side: 'even', text: 'Even with your best' });
  expect(describeGap(-0.04).side).toBe('even');
});

describe('a finished run', () => {
  const best = (value: number) => ({ value, version: '0.4.0', edition: EDITION });

  test('is compared with the numbers that the player sees', () => {
    expect(compareRuns(9.741, best(10.12), TIME)).toEqual({
      isBest: true,
      text: 'New best! 0.37 s faster than 10.12 s.',
      toBeat: 9.741,
    });
    expect(compareRuns(10.33, best(10.12), TIME)).toEqual({
      isBest: false,
      text: '0.21 s slower than your best, 10.12 s.',
      toBeat: 10.12,
    });
    expect(compareRuns(28.4, best(25.9), ROOM)).toEqual({
      isBest: true,
      text: 'New best! 3 mm more than 25 mm.',
      toBeat: 28.4,
    });
    expect(compareRuns(20, best(25), ROOM)).toEqual({
      isBest: false,
      text: '5 mm less than your best, 25 mm.',
      toBeat: 25,
    });
  });

  test('that looks the same is no new best', () => {
    expect(compareRuns(9.7412, best(9.7419), TIME)).toMatchObject({
      isBest: false,
      text: 'The same as your best, 9.75 s.',
    });
    expect(compareRuns(25.9, best(25.1), ROOM).isBest).toBe(false);
  });

  test('that does not count leaves the best one as it is', () => {
    expect(compareRuns(null, best(9.82), TIME)).toEqual({
      isBest: false,
      text: 'Your best is still 9.82 s.',
      toBeat: 9.82,
    });
  });

  test('is not measured against a version in which the robots drove differently', () => {
    const old = { value: 8, version: '0.0.1', edition: EDITION - 1 };
    expect(compareRuns(9.7, old, TIME)).toEqual({
      isBest: false,
      text: 'Your best in version 0.0.1 was 8.00 s.',
      toBeat: 9.7,
    });
    expect(bestText(old, TIME)).toBe('8.00 s in version 0.0.1');
    expect(bestText(best(8), TIME)).toBe('Best 8.00 s');
  });
});

test('the pause menu shows a run in two facts', () => {
  expect(runFacts({ value: 6.31, done: 2, of: 4 }, TIME)).toEqual([
    ['Steps', '2 of 4'],
    ['Time', '6.4 s'],
  ]);
  expect(runFacts({ value: null, done: 0, of: 3 }, ROOM)).toEqual([
    ['Steps', '0 of 3'],
    ['Smallest room', '\u2013'],
  ]);
  expect(runFacts(undefined, TIME)).toEqual([]);
});

test('a star says its target and which way is better', () => {
  expect(starGoal(race, ANY, 1)).toBe('11.3 s or less');
  expect(starGoal(race, ANY, 3)).toBe('9.7 s or less');
  expect(starGoal(room, ANY, 3)).toBe('31 mm or more');
});

test('a first star for every run that counts needs no number', () => {
  const rush = { ...race, firstStar: 'Beat the rival', targets: () => [Infinity, 30, 20] as const };
  expect(starsInReach(rush, ANY, 170)).toBe(1);
  expect(limitFor(rush, ANY, 1)).toBe('Beat the rival');
  expect(starGoal(rush, ANY, 1)).toBe('Beat the rival');
  expect(starGoal(rush, ANY, 2)).toBe('30.0 s or less');
});

test('the stars of all situations are added up, the most of each at any speed', () => {
  const { id: modeId, drill } = getMode('last-seconds');
  const { prepared } = drill!.situations!;
  const [first, second] = prepared;
  const most = 3 * prepared.length;
  const at = (situation: string, mostStars: 1 | 2 | 3, change: Partial<BestRun> = {}) =>
    bestRun({ modeId, robotId: 'tree-lifter', value: 100, situation, mostStars, ...change });
  const sum = (...runs: BestRun[]) =>
    starSum(drill!.situations!, runs, { modeId, robotId: 'tree-lifter' });
  expect(sum()).toBe(`0 of ${most} stars`);
  expect(sum(at(first!.id, 2), at(first!.id, 3, { pace: 'full' }), at(second!.id, 1))).toBe(
    `4 of ${most} stars`,
  );
  expect(sum(at(first!.id, 3, { robotId: 'roller-tube' }))).toBe(`0 of ${most} stars`);
});
