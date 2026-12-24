import { expect, test } from 'vitest';
import { createRandom } from '../shared/random';
import { standing } from './testing';
import { PhysicsWorld } from './world';

const STEPS_UNTIL_ALL_LIE = 192;

/** Seed 7042 is one in ninety: there the engine once pushed a cone out through the mat. */
test.each([7042, 7043])('cones that fall over stay on the mat, seed %i', async (seed) => {
  const random = createRandom(seed);
  const pieces = Array.from({ length: 36 }, (_, i) =>
    standing('cone', -1.45 + Math.floor(i / 6) * 0.56 + 0.05, 0.42 + (i % 6) * 0.24),
  );
  const world = await PhysicsWorld.create({ pieces, robots: [] }, { rate: 120 });
  const engine = world['engine'];
  for (const cone of world['pieces']) {
    const direction = random() * 6.28;
    const [x, z] = [Math.cos(direction), Math.sin(direction)];
    const speed = 0.3 + random() * 1.2;
    const spin = 2 + random() * 14;
    cone.native.SetLinearVelocity(engine.vector([speed * x, 0, speed * z]));
    cone.native.SetAngularVelocity(engine.vector([spin * z, 0, -spin * x]));
    cone.readSpeeds();
  }
  for (let i = 0; i < STEPS_UNTIL_ALL_LIE; i++) {
    world.step({});
    for (const { position } of world.observe().pieces) expect(position[1]).toBeGreaterThan(0.01);
  }
  expect(world.returned).toBe(0);
  world.dispose();
});
