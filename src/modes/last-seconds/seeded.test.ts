import { describe, expect, test } from 'vitest';
import { EXPERT } from '../../control/autopilot';
import { ROBOTS } from '../../robots';
import { CONTAINER } from '../../spec/field';
import { drillOptions, playDrill } from '../testing/play-drill';
import { situationOf } from './index';
import { followPlan } from './pilot';
import data from '../measured-drills.json' with { type: 'json' };
import type { Measured } from '../star-targets';
import { newSituation } from './seeded';
import { SITUATIONS } from './situations';

const seeds = Array.from({ length: 300 }, (_, i) => 1000 + i);
const all = seeds.map(newSituation);

test('the first seeds are the prepared situations, and all others make a new one', () => {
  expect(SITUATIONS.map((_, i) => situationOf(i + 1))).toEqual(SITUATIONS);
  expect(situationOf(SITUATIONS.length + 1).id).toBe('new');
  expect(situationOf(0).id).toBe('new');
});

test('the same seed makes the same situation, and another seed another one', () => {
  expect(newSituation(1000)).toEqual(all[0]);
  expect(new Set(all.map(({ scene }) => JSON.stringify(scene))).size).toBe(all.length);
});

test('there is always something to decide, and the first choice is worth the most', () => {
  for (const { choices } of all) {
    const points = choices.map((choice) => choice.points!);
    expect(points.length).toBeGreaterThanOrEqual(2);
    expect(points.at(-1)).toBeGreaterThan(0);
    expect(points[0]).toBeGreaterThan(points[1]!);
  }
});

test('the claw has room around every loose piece, and no more than three of them cost points', () => {
  for (const { scene, choices } of all) {
    expect(choices).toHaveLength(scene.loose.length);
    scene.loose.forEach(({ at: [x, z] }, i) => {
      for (const { at } of scene.loose.slice(0, i)) {
        expect(Math.hypot(at[0] - x, at[1] - z)).toBeGreaterThan(0.2);
      }
    });
    expect(scene.loose.filter(({ at }) => at[1] < 0).length).toBeLessThanOrEqual(3);
    for (const { at } of scene.stacks)
      expect(Math.abs(at.outwards)).toBeLessThan(CONTAINER.floor + 0.06);
  }
});

describe('with the exact driver', () => {
  test.each(seeds.slice(0, 6).map((seed, i) => ({ seed, robot: ROBOTS[i % ROBOTS.length]! })))(
    'the best choice of seed $seed brings what it says with $robot.name',
    async ({ seed, robot }) => {
      const [best] = newSituation(seed).choices;
      const options = drillOptions({ modeId: 'last-seconds', robotId: robot.id, seed });
      const { drill } = await playDrill(options, followPlan(best.plan, options, EXPERT, seed));
      expect(drill).toMatchObject({ value: best.points, stars: 3, situation: 'new' });
    },
    60_000,
  );
});

test('a careful student can do the best choice in nearly every new situation', () => {
  // Written down as points above or below what the choice promises.
  const all: Readonly<Record<string, Measured>> = data;
  const measured = all['last-seconds/new/best']!;
  for (const paces of Object.values(measured)) {
    for (const { expert, learner } of Object.values(paces)) {
      const share = (runs: readonly (number | null)[]) =>
        runs.filter((value) => value! >= 0).length / runs.length;
      expect(share(expert)).toBeGreaterThan(0.95);
      expect(share(learner)).toBeGreaterThan(0.75);
    }
  }
});
