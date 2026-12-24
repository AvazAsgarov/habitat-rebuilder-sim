/** With two robots on the field, nothing is put on top of anything else. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { Vec2 } from '../shared/math';
import { FIELD_SIZE, PLAN, rectToWorld, START_POSES, TEAMS } from '../spec/field';
import { BLOCK } from '../spec/pieces';
import { apart, inside, outlineOf } from './geometry';
import { standing } from './testing';
import { PhysicsWorld } from './world';

test.each(ROBOTS)('$name starts inside the Starting Plot of either team', async ({ id }) => {
  const robots = TEAMS.map((team) => ({ team, robotId: id, pose: START_POSES[team] }));
  const world = await PhysicsWorld.create({ pieces: [], robots });
  const plots = [rectToWorld(PLAN.bluePlot), rectToWorld(PLAN.redPlot)];
  world['robots'].forEach((robot, i) => expect(inside(plots[i]!, robot.outline())).toBe(true));
  world.dispose();
});

test('a stray piece comes back beside the robot at the wall, not on it', async () => {
  const wall = FIELD_SIZE / 2;
  const robots = TEAMS.map((team) => {
    const { x, z, heading } = START_POSES[team];
    return { team, robotId: 'class-bot-plus', pose: { x: x + Math.sign(x) * 0.05, z, heading } };
  });
  const world = await PhysicsWorld.create({
    pieces: robots.map((_, i) => standing('block', i - 0.5, 1)),
    robots,
  });
  world['robots'].forEach(({ body }, i) => {
    const [x, , z] = body.transform.position;
    world['engine'].place(world['pieces'][i]!, {
      position: [Math.sign(x) * (wall + 0.3), 0.3, z],
      rotation: [0, 0, 0, 1],
    });
  });
  world.step({});
  expect(world.returned).toBe(2);
  for (const { position } of world.observe().pieces) {
    const [x, , z] = position;
    const r = BLOCK.radius;
    const square: Vec2[] = outlineOf({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
    for (const robot of world['robots']) expect(apart(square, robot.outline(), 0.002)).toBe(true);
  }
  world.dispose();
});
