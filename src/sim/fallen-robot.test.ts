/** A robot on its back or side is helpless, but it must stay where it is. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { PoseName } from '../robots/types';
import {
  conjugate,
  fromAxisAngle,
  fromHeading,
  multiply,
  rotate,
  tiltAngle,
  type Vec3,
} from '../shared/math';
import { readQuat, readVector, type SimBody } from './jolt/body';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const ways: readonly (readonly [string, Vec3, number])[] = [
  ['back', [0, 0, 1], 2.6],
  ['back, half tipped', [0, 0, 1], 1.8],
  ['nose', [0, 0, 1], -1.9],
  ['left side', [1, 0, 0], -1.7],
  ['right side', [1, 0, 0], 1.7],
];
const falls = ROBOTS.flatMap(({ id, name }) =>
  ways.map(([place, axis, angle]) => ({ id, name, place, axis, angle })),
);

test.each(falls)('$name on its $place stays there', async ({ id, axis, angle }) => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: id, pose: { x: -1, z: 0.9, heading: 0 } }],
  });
  const { body } = world['robots'][0]!;
  const poses: readonly PoseName[] = ['place-cone', 'start', 'pickup-block'];
  for (const [i, forward] of [0, 1, -1].entries()) {
    const rotation = multiply(fromAxisAngle(axis, angle), fromHeading(i * 2));
    body.carry({ position: [-1, 0.4, 0.9], rotation }, []);
    for (let step = 0; step < 2.5 * world.rate; step++) {
      // The hand moves while the robot falls, and again while it lies on it.
      const pose = step % 100 === 0 ? poses[(i + step / 100) % 3]! : null;
      world.step({ blue: { ...IDLE, forward, turn: forward / 2, pose } });
      // A free fall from there ends at 2.8 m/s.
      expect(Math.hypot(...body.frame.velocity)).toBeLessThan(3.5);
    }
  }
  world.rescue('blue');
  for (let step = 0; step < 6 * world.rate; step++) world.step({ blue: IDLE });
  expect(tiltAngle(world.observe().robots[0]!.rotation)).toBeLessThan(0.02);
  world.dispose();
});

/** Kinetic energy of a body, J. */
function energyOf({ native, mass, velocity, spin }: SimBody): number {
  const properties = native.GetMotionProperties();
  const lightness = readVector(properties.GetInverseInertiaDiagonal());
  const axes = multiply(readQuat(native.GetRotation()), readQuat(properties.GetInertiaRotation()));
  const turning = rotate(conjugate(axes), spin).reduce(
    (sum, n, i) => sum + n ** 2 / lightness[i]!,
    0,
  );
  return (mass * Math.hypot(...velocity) ** 2 + turning) / 2;
}

test.each(ROBOTS)('$name wins no energy while it tumbles through the air', async ({ id }) => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: id, pose: { x: 0, z: 0.9, heading: 0 } }],
  });
  const engine = world['engine'];
  engine.system.SetGravity(engine.vector([0, 0, 0]));
  const { body } = world['robots'][0]!;
  body.carry({ position: [0, 3, 0.9], rotation: [0, 0, 0, 1] }, []);
  // The wheels of one side run forward at full speed, the others back.
  for (let step = 0; step < world.rate; step++) world.step({ blue: { ...IDLE, turn: 1 } });
  const all = [...body.bodies, ...body.treads.values()];
  for (const {
    native,
    spin: [x, y, z],
  } of all) {
    native.SetAngularVelocity(engine.vector([x + 3, y + 2, z + 4]));
  }
  engine.readSpeeds();
  // From here on nobody drives, and the motors only brake.
  world.step({});
  const energy = () => all.reduce((sum, one) => sum + energyOf(one), 0);
  const start = energy();
  let least = start;
  for (let step = 0; step < 2 * world.rate; step++) {
    world.step({});
    const now = energy();
    // The motors that hold the arm swing it back a little.
    expect(now).toBeLessThan(least + start / 20);
    least = Math.min(least, now);
  }
  world.dispose();
});
