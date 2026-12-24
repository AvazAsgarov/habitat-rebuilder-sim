/** With two robots on the field, nothing is put on top of anything else. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { IDENTITY, type Quat } from '../shared/math';
import { FIELD_SIZE, PLAN, rectToWorld, START_POSES, TEAMS } from '../spec/field';
import { apart, inside } from './geometry';
import { standing } from './testing';
import { PhysicsWorld } from './world';

test.each(ROBOTS)('$name starts inside the Starting Plot of either team', async ({ id }) => {
  const robots = TEAMS.map((team) => ({ team, robotId: id, pose: START_POSES[team] }));
  const world = await PhysicsWorld.create({ pieces: [], robots });
  const plots = [rectToWorld(PLAN.bluePlot), rectToWorld(PLAN.redPlot)];
  world['robots'].forEach((robot, i) => expect(inside(plots[i]!, robot.outline())).toBe(true));
  world.dispose();
});

const ALONG_WALL: Quat = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
const TOWARDS_WALL: Quat = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
const strays = ROBOTS.flatMap(({ id }) => [
  { id, kind: 'block', how: 'flat', rotation: IDENTITY } as const,
  { id, kind: 'cone', how: 'standing', rotation: IDENTITY } as const,
  { id, kind: 'cone', how: 'lying along the wall', rotation: ALONG_WALL } as const,
  { id, kind: 'cone', how: 'lying across', rotation: TOWARDS_WALL } as const,
]);

test.each(strays)(
  'a stray $kind comes back $how beside $id at the wall, not on it',
  async ({ id, kind, rotation }) => {
    const robots = TEAMS.map((team) => {
      const { x, z, heading } = START_POSES[team];
      return { team, robotId: id, pose: { x: x + Math.sign(x) * 0.05, z, heading } };
    });
    const world = await PhysicsWorld.create({
      pieces: robots.map((_, i) => standing(kind, i - 0.5, 1)),
      robots,
    });
    // Each piece flies out over the wall right behind a robot.
    world['robots'].forEach(({ body }, i) => {
      const [x, , z] = body.transform.position;
      const position = [Math.sign(x) * (FIELD_SIZE / 2 + 0.3), 0.3, z] as const;
      world['engine'].place(world['pieces'][i]!, { position, rotation });
    });
    world.step({});
    expect(world.returned).toBe(2);
    const before = world.observe().pieces;
    for (const piece of world['pieceOutlines'](() => true)) {
      for (const robot of world['robots']) {
        expect(apart(piece, robot.outline(), 0.0049)).toBe(true);
      }
    }
    // Two bodies inside each other would touch now, and fly apart in the next moment.
    for (let i = 0; i < world.rate; i++) {
      const touching = world.observe().contacts.map(({ a, b }) => `${a} ${b}`);
      expect(touching.filter((pair) => /robot/.test(pair) && /piece/.test(pair))).toEqual([]);
      world.step({});
    }
    world.observe().pieces.forEach(({ position }, i) => {
      const [x, , z] = before[i]!.position;
      expect(Math.hypot(position[0] - x, position[2] - z)).toBeLessThan(0.002);
    });
    world.dispose();
  },
);
