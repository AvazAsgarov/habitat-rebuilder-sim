/** With two robots on the field, nothing is put on top of anything else. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { IDENTITY, rotate, type Quat } from '../shared/math';
import {
  CONTAINER_SPOTS,
  FACINGS,
  FIELD_SIZE,
  PLAN,
  rectToWorld,
  START_POSES,
  startPose,
  TEAMS,
} from '../spec/field';
import { apart, inside } from './geometry';
import { ROBOT, run, standing } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const starts = ROBOTS.flatMap((robot) => FACINGS.map((facing) => ({ ...robot, facing })));

test.each(starts)(
  '$name starts inside the Starting Plot of either team and looks at the $facing',
  async ({ id, facing }) => {
    const robots = TEAMS.map((team) => ({ team, robotId: id, pose: startPose(team, facing) }));
    const world = await PhysicsWorld.create({ pieces: [], robots });
    const plots = [rectToWorld(PLAN.bluePlot), rectToWorld(PLAN.redPlot)];
    const why = 'its frame starts in the middle of the plot: nothing may reach out over 30 cm';
    world['robots'].forEach((robot, i) =>
      expect(inside(plots[i]!, robot.outline()), why).toBe(true),
    );
    world.observe().robots.forEach(({ position, rotation }) => {
      const ahead = rotate(rotation, [1, 0, 0]);
      const target =
        facing === 'nursery' ? [0, position[2]] : [position[0], CONTAINER_SPOTS[0]!.position[2]];
      const way = [target[0]! - position[0], target[1]! - position[2]];
      expect((ahead[0] * way[0]! + ahead[2] * way[1]!) / Math.hypot(...way)).toBeCloseTo(1, 3);
    });
    world.dispose();
  },
);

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

test.each([0, 0.004, 0.008, 0.012])(
  'no robot is pushed without a touch, also when a turning corner only grazes it (%d m nearer)',
  async (nearer) => {
    const world = await PhysicsWorld.create({
      pieces: [],
      robots: [
        { team: 'blue', robotId: 'tree-lifter', pose: { x: -0.35, z: 1, heading: 0 } },
        { team: 'red', robotId: ROBOT, pose: { x: -0.45, z: 0.48 + nearer, heading: 0 } },
      ],
    });
    run(world, 1, { ...IDLE, pose: 'pickup-cone' });
    const speedOfRed = (): number => Math.hypot(...world.observe().robots[1]!.velocity);
    for (let i = 0; i < 2 * world.rate && speedOfRed() < 0.05; i++) {
      world.step({ blue: { ...IDLE, turn: 1 } });
    }
    expect(speedOfRed()).toBeGreaterThan(0.05);
    const touching = world.observe().contacts.map(({ a, b }) => `${a} ${b}`);
    expect(touching.some((pair) => /blue/.test(pair) && /red/.test(pair))).toBe(true);
    world.dispose();
  },
);
