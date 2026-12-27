import { describe, expect, test } from 'vitest';
import {
  starsFor,
  targetsOfRun,
  type DrillDefinition,
  type Driven,
  type Measure,
  type StarTargets,
} from './drill';

const ANY: Driven = { robotId: 'any', pace: 'calm' };
const drill = (better: Measure['better'], targets: StarTargets): DrillDefinition => ({
  measure: { label: 'Something', unit: 'mm', better },
  targets: () => targets,
  createJudge: () => {
    throw new Error('not needed');
  },
});

test.each([
  [null, 0],
  [4.9, 0],
  [5, 1],
  [9.9, 1],
  [10, 2],
  [15, 3],
  [40, 3],
])('more room is better: %s mm earns %i stars', (value, stars) => {
  expect(starsFor(drill('higher', [5, 10, 15]), ANY, value)).toBe(stars);
});

test.each([
  [null, 0],
  [30.1, 0],
  [30, 1],
  [20, 2],
  [12.1, 2],
  [12, 3],
  [1, 3],
])('less time is better: %s s earns %i stars', (value, stars) => {
  expect(starsFor(drill('lower', [30, 20, 12]), ANY, value)).toBe(stars);
});

describe('a run with a change of speed', () => {
  const TARGETS = { calm: [9, 7, 5], normal: [8, 7.5, 6], full: [10, 6, 5.5] } as const;
  const race = { ...drill('lower', [0, 0, 0]), targets: ({ pace }: Driven) => TARGETS[pace] };
  const FULL: Driven = { robotId: 'any', pace: 'full' };

  test('gets each star at the speed where it is hardest', () => {
    expect(targetsOfRun(race, FULL)).toEqual(TARGETS.full);
    expect(targetsOfRun(race, { ...FULL, paces: ['calm', 'full'] })).toEqual([9, 6, 5]);
    expect(targetsOfRun(race, { ...FULL, paces: ['calm', 'normal', 'full'] })).toEqual([8, 6, 5]);
    const room = { ...race, measure: { ...race.measure, better: 'higher' } } as const;
    expect(targetsOfRun(room, { ...FULL, paces: ['normal', 'full'] })).toEqual([10, 7.5, 6]);
  });

  test('so a faster speed on the way never brings a star', () => {
    expect(starsFor(race, FULL, 5.4)).toBe(3);
    expect(starsFor(race, { ...FULL, paces: ['calm', 'full'] }, 5.4)).toBe(2);
  });

  test('earns nothing while one of its speeds is not measured', () => {
    const half = {
      ...race,
      targets: ({ pace }: Driven) =>
        (pace === 'calm' ? [NaN, NaN, NaN] : TARGETS[pace]) as StarTargets,
    };
    expect(starsFor(half, { ...FULL, paces: ['calm', 'full'] }, 1)).toBe(0);
  });
});
