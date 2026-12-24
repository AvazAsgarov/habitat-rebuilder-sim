import { describe, expect, test } from 'vitest';
import { PACES } from '../progress';
import { ROBOTS } from '../robots';
import { starsFor } from './drill';
import { getMode, MODES } from './list';
import { targetsFrom } from './star-targets';
import { PILOTS } from './testing/pilots';

describe('from runs to stars', () => {
  test('one star is three of four learner runs, three stars three of four exact runs', () => {
    const runs = { learner: [12, 30, 20, 25], expert: [31, 29, 32, 3] };
    expect(targetsFrom(runs, 'higher', 1)).toEqual([20, 24, 29]);
    const times = { learner: [9, 7, 12, 8], expert: [5, 6, 5.5, null] };
    expect(targetsFrom(times, 'lower', 0.5)).toEqual([9, 7.5, 6]);
  });

  test('a star is rounded to the easier side', () => {
    expect(targetsFrom({ learner: [20.9], expert: [30.9] }, 'higher', 1)).toEqual([20, 25, 30]);
    expect(targetsFrom({ learner: [9.1], expert: [6.1] }, 'lower', 0.5)).toEqual([9.5, 8, 6.5]);
    // What lies exactly on a step stays there, whatever the computer makes of 8.3 / 0.1.
    expect(targetsFrom({ learner: [8.3], expert: [4.7] }, 'lower', 0.1)).toEqual([8.3, 6.5, 4.7]);
  });

  test('ease makes the first star easier, and the second lies halfway again', () => {
    const runs = { learner: [6], expert: [4] };
    expect(targetsFrom(runs, 'lower', 0.5, 1.5)).toEqual([9, 6.5, 4]);
  });

  test('a failed run is the worst of all', () => {
    const runs = { learner: [null, 20, 22, 24], expert: [30] };
    expect(targetsFrom(runs, 'higher', 1)[0]).toBe(20);
    expect(targetsFrom({ ...runs, learner: [null, null, 22, 24] }, 'higher', 1)[0]).toBe(-Infinity);
    expect(targetsFrom({ ...runs, learner: [null, 9, 8, 7] }, 'lower', 1)[0]).toBe(9);
  });
});

const drills = MODES.flatMap(({ id, drill }) => (drill ? [{ id, drill }] : []));

test('every drill has an automatic driver', () => {
  expect(Object.keys(PILOTS)).toEqual(drills.map(({ id }) => id));
});

const driven = ROBOTS.flatMap(({ id }) => PACES.map((pace) => ({ robotId: id, pace })));

describe.each(drills)('$id', ({ drill }) => {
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
});

test.each(driven)('$robotId at $pace speed earns a star with every win over the rival', (how) => {
  const { drill } = getMode('nursery-rush');
  expect(starsFor(drill!, how, 179.9)).toBe(1);
  expect(starsFor(drill!, how, null)).toBe(0);
});

test.each(ROBOTS)('a faster robot has harder stars in the ramp run: $name', ({ id }) => {
  const { drill } = getMode('ramp-run');
  const [calm, normal, full] = PACES.map((pace) => drill!.targets({ robotId: id, pace }));
  for (const star of [0, 1, 2]) {
    expect(normal![star]).toBeLessThan(calm![star]!);
    expect(full![star]).toBeLessThan(normal![star]!);
  }
});
