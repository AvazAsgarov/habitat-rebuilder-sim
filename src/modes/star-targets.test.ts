import { describe, expect, test } from 'vitest';
import type { Pace } from '../control/types';
import { PACES } from '../progress';
import { ROBOTS } from '../robots';
import { starsFor } from './drill';
import { getMode, MODES } from './list';
import data from './measured-drills.json' with { type: 'json' };
import { targetsFrom, type Measured } from './star-targets';
import { PILOTS } from './testing/pilots';

describe('from runs to stars', () => {
  const EIGHT = [12, 20, 21, 22, 23, 24, 26, 28];

  test('one star is seven of eight learner runs, three stars three of four exact runs', () => {
    const runs = { learner: EIGHT, expert: [31, 30, 32, 3] };
    // Two of the eight are good runs, from 26 on. Halfway to 30 is 28.
    expect(targetsFrom(runs, 'higher', 1)).toEqual([20, 28, 30]);
    const times = { learner: [9, 7, 12, 8, 8, 8, 8, 6], expert: [4, 5, 4.5, null] };
    expect(targetsFrom(times, 'lower', 0.5)).toEqual([9, 6, 5]);
  });

  test('a star is rounded to the easier side', () => {
    expect(targetsFrom({ learner: [20.9], expert: [30.9] }, 'higher', 1)).toEqual([20, 25, 30]);
    expect(targetsFrom({ learner: [9.1], expert: [6.1] }, 'lower', 0.5)).toEqual([9.5, 8, 6.5]);
    // What lies exactly on a step stays there, whatever the computer makes of 8.3 / 0.1.
    expect(targetsFrom({ learner: [8.3], expert: [4.7] }, 'lower', 0.1)).toEqual([8.3, 6.5, 4.7]);
  });

  test('ease makes the first star easier and leaves the others', () => {
    const runs = { learner: [6], expert: [4] };
    expect(targetsFrom(runs, 'lower', 0.5, 1.5)).toEqual([9, 5, 4]);
  });

  test('a failed run is the worst of all', () => {
    const learner = [null, 20, 22, 22, 22, 22, 22, 24];
    const runs = { learner, expert: [30] };
    expect(targetsFrom(runs, 'higher', 1)[0]).toBe(20);
    const failsTwice = { ...runs, learner: [null, ...learner.slice(0, 7)] };
    expect(targetsFrom(failsTwice, 'higher', 1)[0]).toBe(-Infinity);
  });

  test('no star asks for more than the exact driver reaches, however lucky a learner is', () => {
    const learner = [22, 24, 26, 27, 28, 28, 29.5, 30.2];
    expect(targetsFrom({ learner, expert: [30.2, 29.4] }, 'higher', 1)).toEqual([24, 28, 29]);
    expect(targetsFrom({ learner, expert: [25.1] }, 'higher', 1)).toEqual([23, 24, 25]);
  });
});

const runsOf = (id: string): Measured => data[id as keyof typeof data];
const drills = MODES.flatMap(({ id, drill }) => (drill ? [{ id, drill }] : []));

test('every drill has an automatic driver', () => {
  expect(Object.keys(PILOTS)).toEqual(drills.map(({ id }) => id));
});

const driven = ROBOTS.flatMap(({ id }) => PACES.map((pace) => ({ robotId: id, pace })));

/**
 * Here a learner lands as well as the exact driver so often that no star between the two is left. It
 * is a known gap, see docs/status.md. A list, so that a new one is seen, and one that is gone.
 */
const LUCKY = PACES.map((pace) => `precision, roller-tube, ${pace}`);

// A drill with situations has stars for every one of them, and tests of its own.
describe.each(drills.filter(({ drill }) => !drill.situations))('$id', ({ id, drill }) => {
  test.each(driven)('each star of $robotId at $pace speed is harder than the last', (how) => {
    const sign = drill.measure.better === 'higher' ? 1 : -1;
    const [one, two, three] = drill.targets(how).map((target) => sign * target) as [
      number,
      number,
      number,
    ];
    expect(Number.isFinite(one)).toBe(drill.firstStar === undefined);
    expect(two).toBeGreaterThan(one);
    expect(three).toBeGreaterThan(two);
  });

  test.each(driven)('a learner with $robotId at $pace speed is sure of one star only', (how) => {
    const { learner } = runsOf(id)[how.robotId]![how.pace];
    const withStars = (stars: number): number =>
      learner.filter((value) => starsFor(drill, how, value) >= stars).length / learner.length;
    expect(withStars(1)).toBeGreaterThanOrEqual(7 / 8);
    const isLuck = LUCKY.includes(`${id}, ${how.robotId}, ${how.pace}`);
    if (isLuck) expect(withStars(2)).toBeGreaterThanOrEqual(1 / 4);
    else expect(withStars(2)).toBeLessThan(1 / 4);
  });

  test.each(driven)('the exact driver earns three stars with $robotId at $pace speed', (how) => {
    const { expert } = runsOf(id)[how.robotId]![how.pace];
    const best = expert.filter((value) => starsFor(drill, how, value) === 3).length;
    expect(best / expert.length).toBeGreaterThanOrEqual(3 / 4);
  });
});

test.each(driven)('$robotId at $pace speed earns a star with every win over the rival', (how) => {
  const { drill } = getMode('nursery-rush');
  expect(starsFor(drill!, how, 179.9)).toBe(1);
  expect(starsFor(drill!, how, null)).toBe(0);
});

/**
 * Here the exact driver or the learner leaves less room when the robot is faster, by one or two
 * millimetres, so the faster robot has an easier star. Nobody can win one with it by changing the speed
 * on the way, see `targetsOfRun`. A list, so that a new one is seen, and one that is gone.
 */
const EASIER = ['precision, class-bot-plus, normal', 'precision, roller-tube, full'];

test.each(drills)('no star of $id gets easier with a faster robot', ({ id, drill }) => {
  const sign = drill.measure.better === 'higher' ? 1 : -1;
  const starts = drill.situations?.prepared.map(({ seed }) => ({ seed })) ?? [{}];
  const isEasier = (robotId: string, pace: Pace, than: Pace): boolean =>
    starts.some((start) => {
      const [own, slower] = [pace, than].map((one) =>
        drill.targets({ ...start, robotId, pace: one }),
      );
      return own!.some((target, star) => sign * target < sign * slower![star]!);
    });
  const easier = driven.filter(({ robotId, pace }) =>
    PACES.slice(0, PACES.indexOf(pace)).some((than) => isEasier(robotId, pace, than)),
  );
  expect(easier.map(({ robotId, pace }) => `${id}, ${robotId}, ${pace}`)).toEqual(
    EASIER.filter((name) => name.startsWith(`${id},`)),
  );
});

test.each(ROBOTS)('a faster robot has harder stars in the ramp run: $name', ({ id }) => {
  const { drill } = getMode('ramp-run');
  const [calm, normal, full] = PACES.map((pace) => drill!.targets({ robotId: id, pace }));
  for (const star of [0, 1, 2]) {
    expect(normal![star]).toBeLessThan(calm![star]!);
    expect(full![star]).toBeLessThan(normal![star]!);
  }
});
