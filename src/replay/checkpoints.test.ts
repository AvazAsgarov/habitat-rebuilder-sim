import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { FakeWorld } from '../rules/testing/fake-world';
import { scene } from '../rules/testing/scene';
import { createRandom } from '../shared/random';
import { createWorld, fillNursery } from '../sim';
import { START_POSES } from '../spec/field';
import { Checkpoints } from './index';

/** Keeps the start and then every second, each with its number. */
function kept(seconds: number, keepSeconds = 300) {
  const world = new FakeWorld({ pieces: [], robots: [] }, () => scene());
  const checkpoints = new Checkpoints<number>(world, keepSeconds);
  checkpoints.keep(0);
  for (let second = 1; second <= seconds; second++) {
    for (let step = 0; step < world.rate; step++) world.step({});
    checkpoints.keep(second);
  }
  const held = () => world.saved.filter(({ released }) => !released).map(({ tick }) => tick / 120);
  return { world, checkpoints, held };
}

test('leads to the last moment at or before a step, and forgets the later ones', () => {
  const { world, checkpoints, held } = kept(6);
  expect(checkpoints.goBack(4 * 120 + 119)).toBe(4);
  expect(world.steps).toHaveLength(4 * 120);
  expect(held()).toEqual([0, 1, 2, 3, 4]);
  expect(checkpoints.goBack(3 * 120)).toBe(3);
  // The same moment can be reached again.
  expect(checkpoints.goBack(3 * 120)).toBe(3);
  expect(checkpoints.goBack(-1)).toBe(0);
  expect(held()).toEqual([0]);
});

test('before the first moment there is only the first one', () => {
  const { checkpoints, held } = kept(20, 5);
  expect(held()).toEqual([15, 16, 17, 18, 19, 20]);
  expect(checkpoints.start).toBe(15 * 120);
  expect(checkpoints.goBack(3 * 120)).toBe(15);
});

test('without any moment nothing happens', () => {
  const world = new FakeWorld({ pieces: [], robots: [] }, () => scene());
  const checkpoints = new Checkpoints<number>(world, 300);
  expect([checkpoints.start, checkpoints.goBack(100)]).toEqual([null, null]);
});

test('gives everything back at the end', () => {
  const { checkpoints, held } = kept(3);
  checkpoints.dispose();
  expect(held()).toEqual([]);
  expect(checkpoints.start).toBeNull();
});

test.each(ROBOTS)('$name on a full field is kept in a fraction of a picture', async ({ id }) => {
  const world = await createWorld({
    pieces: fillNursery(createRandom(1)),
    robots: [{ team: 'blue', robotId: id, pose: START_POSES.blue }],
  });
  const checkpoints = new Checkpoints<null>(world, 300);
  const costs = Array.from({ length: 60 }, () => {
    world.step({});
    const before = performance.now();
    checkpoints.keep(null);
    return performance.now() - before;
  });
  // One picture of sixty in a second has 16.7 ms. The middle one, because other programs disturb some.
  expect(costs.sort((a, b) => a - b)[30]).toBeLessThan(4);
  world.dispose();
});
