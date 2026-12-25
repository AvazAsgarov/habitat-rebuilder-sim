/** Wheels are light and stick out at the sides. A wall that stops one has to stop the whole robot. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { Wheel } from '../robots/types';
import type { Vec3 } from '../shared/math';
import { apply } from '../shared/transform';
import { CONTAINER, CONTAINER_SPOTS, FIELD_SIZE } from '../spec/field';
import { run } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

/** At full speed the tail moves this far in half a step, before anything can stop it. */
const HALF_STEP = 0.006;

const edges = ({ radius, width }: Wheel): Vec3[] =>
  Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).flatMap((angle) =>
    [-width / 2, width / 2].map((z): Vec3 => [
      radius * Math.cos(angle),
      radius * Math.sin(angle),
      z,
    ]),
  );

/** How far a point is behind the wall, or in the plastic of a container. */
const intoWall = ([, , z]: Vec3): number => z - FIELD_SIZE / 2;
const intoContainer = ([x, y, z]: Vec3): number =>
  Math.max(
    ...CONTAINER_SPOTS.map(({ position }) => {
      const up = y / CONTAINER.height;
      const half = (bottom: number, top: number) => (bottom + (top - bottom) * up) / 2;
      return Math.min(
        half(CONTAINER.bottomLength, CONTAINER.topLength) - Math.abs(x - position[0]),
        half(CONTAINER.bottomWidth, CONTAINER.topWidth) - Math.abs(z - position[2]),
      );
    }),
  );

const [, { position: container }] = CONTAINER_SPOTS as readonly [unknown, { position: Vec3 }];
const RIM = container[2] + CONTAINER.topWidth / 2;
const obstacles = [
  { obstacle: 'the wall', x: 0.7, z: FIELD_SIZE / 2 - 0.25, into: intoWall },
  { obstacle: 'a container', x: container[0], z: RIM + 0.23, into: intoContainer },
];
const cases = ROBOTS.flatMap((robot) =>
  obstacles.map((obstacle) => ({ name: robot.name, robot, ...obstacle })),
);

test.each(cases)('$name swings its tail against $obstacle', async ({ robot, x, z, into }) => {
  let deepest = 0;
  for (const heading of [0, -0.2, Math.PI]) {
    for (const command of [{ turn: 1 }, { turn: 0.3 }, { turn: -1, forward: 0.6 }]) {
      const world = await PhysicsWorld.create({
        pieces: [],
        robots: [{ team: 'blue', robotId: robot.id, pose: { x, z, heading } }],
      });
      run(world, 0.4, { ...IDLE, pose: 'carry' });
      for (let i = 0; i < world.rate; i++) {
        world.step({ blue: { ...IDLE, ...command } });
        world['robots'][0]!.body.wheels.forEach(({ transform }, k) => {
          for (const point of edges(robot.wheels[k]!)) {
            deepest = Math.max(deepest, into(apply(transform, point)));
          }
        });
      }
      world.dispose();
    }
  }
  expect(deepest).toBeLessThan(HALF_STEP);
});
