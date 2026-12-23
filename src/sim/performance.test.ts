import { expect, test } from 'vitest';
import { createRandom } from '../shared/random';
import { fillNursery } from './nursery';
import { ROBOT } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

test('one robot and 36 pieces: a simulated second costs under 300 ms', { retry: 2 }, async () => {
  const world = await PhysicsWorld.create({
    pieces: fillNursery(createRandom(2)),
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1.1, z: 0.9, heading: 0 } }],
  });
  const costs: number[] = [];
  for (let second = 0; second < 8; second++) {
    const start = performance.now();
    // Pushes a pile of pieces around the whole time, and is looked at as often as in the app.
    for (let i = 0; i < world.rate; i++) {
      world.step({ blue: { ...IDLE, forward: second % 2 ? -0.5 : 0.8, turn: 0.3 } });
      if (i % 2 === 0) world.frame();
      if (i % 12 === 0) world.observe();
    }
    costs.push(performance.now() - start);
  }
  // Other programs only ever make it slower, so the middle value is the fairest.
  const median = costs.sort((a, b) => a - b)[costs.length >> 1]!;
  expect(median).toBeLessThan(300);
  world.dispose();
});
