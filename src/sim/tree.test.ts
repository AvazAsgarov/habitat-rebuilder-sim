import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { tiltAngle } from '../shared/math';
import { CONTAINER, CONTAINER_SPOTS } from '../spec/field';
import { BLOCK, CONE } from '../spec/pieces';
import { Pilot, standing } from './testing';
import type { PieceStart, PieceState } from './types';
import { PhysicsWorld } from './world';

const [X, , Z] = CONTAINER_SPOTS[1]!.position;
const FLOOR = 'container:blue:1:floor';
const HEIGHTS = [BLOCK.height / 2, BLOCK.height * 1.5, BLOCK.height * 2 + CONE.height / 2];

/**
 * Lets a robot build one tree at x by its recipe. Its pieces are the first three. The cone waits on
 * the other side than the tree, or a turning robot would run over it.
 */
async function build(robot: RobotDefinition, x: number, others: PieceStart[] = []) {
  const side = x > X ? -1 : 1;
  const world = await PhysicsWorld.create({
    pieces: [
      standing('block', X, Z + 0.49),
      standing('block', X - side * 0.35, Z + 0.74),
      standing('cone', X + side * 0.4, Z + 0.79),
      ...others,
    ],
    robots: [
      { team: 'blue', robotId: robot.id, pose: { x: X, z: Z + 0.94, heading: Math.PI / 2 } },
    ],
  });
  const pilot = new Pilot(world);
  pilot.goTo('carry');
  const waiting = { block: [0, 1], cone: [2] };
  for (const step of robot.recipe) {
    if (step.over === 'container') {
      pilot.park([x, Z + 0.75]);
      pilot.follow(step, [x, Z]);
    } else {
      const { position } = world.observe().pieces[waiting[step.over].shift()!]!;
      pilot.follow(step, [position[0], position[2]]);
    }
  }
  pilot.wait(2);
  return world;
}

/** Checks a whole tree at x and returns the pairs of bodies that touch in it. */
function expectTree(pieces: readonly PieceState[], x: number): string[][] {
  const tree = [...pieces].sort((one, other) => one.position[1] - other.position[1]);
  expect(tree.map(({ kind }) => kind)).toEqual(['block', 'block', 'cone']);
  tree.forEach(({ position, rotation, speed }, level) => {
    expect(Math.abs(position[1] - CONTAINER.floor - HEIGHTS[level]!)).toBeLessThan(0.002);
    expect(Math.hypot(position[0] - x, position[2] - Z)).toBeLessThan(0.02);
    expect(tiltAngle(rotation)).toBeLessThan(0.02);
    expect(speed).toBeLessThan(0.002);
  });
  const [first, second, cone] = tree.map(({ id }) => `piece:${id}`) as [string, string, string];
  return [
    [FLOOR, first],
    [first, second],
    [second, cone],
  ];
}

/** Every pair with a piece in it. Nothing else may touch: no wall, no robot, no other tree. */
function expectOnlyTouching(world: PhysicsWorld, pairs: string[][]): void {
  const sorted = (list: string[][]) => list.map((pair) => [...pair].sort()).sort();
  const touching = world.observe().contacts.map(({ a, b }): string[] => [a, b]);
  expect(sorted(touching.filter((pair) => /piece/.test(`${pair}`)))).toEqual(sorted(pairs));
}

test.each(ROBOTS)('$name builds a whole tree in a container by its recipe', async (robot) => {
  const world = await build(robot, X);
  expectOnlyTouching(world, expectTree(world.observe().pieces, X));
  expect(world.returned).toBe(0);
  world.dispose();
});

/** Two trees side by side, each this far from the middle of the container. */
const BESIDE = 0.055;
const sides = ROBOTS.flatMap((robot) =>
  [-1, 1].map((side) => ({ name: robot.name, robot, side: side < 0 ? 'left' : 'right', x: side })),
);

test.each(sides)(
  '$name builds a second tree to the $side of the first one',
  async ({ robot, x: side }) => {
    const first = X - side * BESIDE;
    const world = await build(robot, X + side * BESIDE, [
      standing('block', first, Z, CONTAINER.floor),
      standing('block', first, Z, CONTAINER.floor + BLOCK.height),
      standing('cone', first, Z, CONTAINER.floor + 2 * BLOCK.height),
    ]);
    const { pieces } = world.observe();
    expectOnlyTouching(world, [
      ...expectTree(pieces.slice(0, 3), X + side * BESIDE),
      ...expectTree(pieces.slice(3), first),
    ]);
    world.dispose();
  },
);
