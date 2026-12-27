/** The moments of real robots with real physics, where claws open slowly and pieces bounce. */
import { expect, test } from 'vitest';
import { tripsOf } from '../control/autopilot/trips';
import { ROBOTS } from '../robots';
import { Referee } from '../rules';
import { buildTree, Pilot, treeAround } from '../sim/testing';
import { PhysicsWorld } from '../sim/world';
import { CONTAINER_SPOTS, type Team } from '../spec/field';
import { Scoreboard } from './scoreboard';

/** What the three pieces of a tree earn, from below. The cone brings the bonus with it. */
const WORTH = [10, 30, 100];
const sum = (points: readonly number[]): number => points.reduce((one, other) => one + other, 0);

test.each(ROBOTS)('$name builds a tree and every gain shows once', async (robot) => {
  const team: Team = 'blue';
  const [x, , z] = CONTAINER_SPOTS.filter((spot) => spot.team === team)[1]!.position;
  const world = await PhysicsWorld.create({
    pieces: treeAround([x, z]),
    robots: [{ team, robotId: robot.id, pose: { x, z: z + 0.94, heading: Math.PI / 2 } }],
  });
  const board = new Scoreboard(world.observe(), 140);
  const before = board.scores[team]!.total;
  const pilot = new Pilot(world, team, () => board.watch(world.observe()));
  buildTree(pilot, robot, [x, z]);
  pilot.wait(1);

  const { moments } = board.takeNews();
  const placed = moments.filter(({ rule }) => rule !== 'P-LOOSE');
  expect(placed.map(({ kind }) => kind)).toEqual(placed.map(() => 'gain'));
  // Whoever brings several pieces on one trip earns for all of them at once.
  const worth = [...WORTH];
  const gains = tripsOf(robot).map(({ takes }) => sum(worth.splice(0, takes.length)));
  expect(placed.map(({ points }) => points)).toEqual(gains);
  expect(placed.at(-1)).toMatchObject({ team, rule: 'S-TREE' });
  const [atX, , atZ] = placed.at(-1)!.at!;
  expect(Math.hypot(atX - x, atZ - z)).toBeLessThan(0.02);

  expect(before + sum(moments.map(({ points }) => points))).toBe(140);
  expect(board.scores[team]!.total).toBe(140);
  expect(new Referee({ treeValue: 140 }).score(world.observe(), team).total).toBe(140);
  world.dispose();
});
