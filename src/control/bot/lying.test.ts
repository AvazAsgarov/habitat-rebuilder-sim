import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import type { Vec2 } from '../../shared/math';
import { PhysicsWorld } from '../../sim/world';
import { liesDown } from './lying';
import { outlineOf } from './outline';

const DIRECTIONS = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

/** How far an outline reaches in every direction. */
const reaches = (outline: readonly Vec2[]): number[] =>
  DIRECTIONS.map((angle) =>
    Math.max(...outline.map(([x, z]) => x * Math.cos(angle) + z * Math.sin(angle))),
  );

test.each(ROBOTS)('sees all of a $name that lies on its back', async ({ id }) => {
  const pose = { x: 1.2, z: 0.8, heading: 0.3 };
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: id, pose }],
  });
  const robot = world['robots'][0]!;
  expect(liesDown(world.observe().robots[0]!)).toBe(false);
  robot.body.carry({ position: [1.2, 0.5, 0.8], rotation: [1, 0, 0, 0] }, []);
  for (let i = 0; i < 2 * world.rate; i++) world.step({});
  const seen = outlineOf(world.observe().robots[0]!);
  const real = reaches(robot.outline());
  reaches(seen).forEach((reach, i) => {
    expect(reach).toBeGreaterThan(real[i]! - 0.002);
    // The wheels count as boxes, so it may look a little bigger.
    expect(reach).toBeLessThan(real[i]! + 0.02);
  });
  world.dispose();
});
