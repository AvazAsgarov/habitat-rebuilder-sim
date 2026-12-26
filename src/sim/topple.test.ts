import { expect, test } from 'vitest';
import { fromAxisAngle, tiltAngle } from '../shared/math';
import { createRandom } from '../shared/random';
import { BLOCK, CONE } from '../spec/pieces';
import { degrees } from '../spec/units';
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

// Its heaviest point is 44 mm above a base of 31 mm radius: that balances at 35 degrees.
test.each([
  [32, 'stands up again'],
  [38, 'falls over'],
])('a cone that leans %i degrees %s', async (angle, what) => {
  const lean = degrees(angle);
  const height = (CONE.height / 2) * Math.cos(lean) + CONE.radius * Math.sin(lean);
  const leaning = {
    ...standing('cone', 0, 1),
    position: [0, height, 1],
    rotation: fromAxisAngle([0, 0, 1], lean),
  } as const;
  const world = await PhysicsWorld.create({ pieces: [leaning], robots: [] });
  for (let i = 0; i < 2 * world.rate; i++) world.step({});
  const tilt = tiltAngle(world.observe().pieces[0]!.rotation);
  if (what === 'falls over') expect(tilt).toBeGreaterThan(degrees(80));
  else expect(tilt).toBeLessThan(degrees(2));
  world.dispose();
});

test('the engine turns a cone as a solid of even foam, the block too', async () => {
  const pieces = [standing('cone', 0, 1), standing('block', 0.5, 1)];
  const world = await PhysicsWorld.create({ pieces, robots: [] });
  const [cone, block] = world['pieces'].map(({ inverseInertia }) =>
    inverseInertia.map((v) => 1 / v),
  );
  const { mass, radius, tipRadius, height, centerOfMass } = CONE;
  // About its axis, and across it by thin slices, both through its centre of mass.
  const axis = (0.3 * mass * (radius ** 5 - tipRadius ** 5)) / (radius ** 3 - tipRadius ** 3);
  let [across, volume] = [0, 0];
  for (let i = 0; i < 1000; i++) {
    const y = ((i + 0.5) / 1000) * height;
    const area = (radius + ((tipRadius - radius) * y) / height) ** 2;
    volume += area;
    across += area * (area / 4 + (y - centerOfMass) ** 2);
  }
  expect(Math.min(...cone!) / axis).toBeCloseTo(1, 3);
  expect(Math.max(...cone!) / ((mass * across) / volume)).toBeCloseTo(1, 3);
  expect(Math.max(...block!) / ((BLOCK.mass * BLOCK.radius ** 2) / 2)).toBeCloseTo(1, 3);
  world.dispose();
});
