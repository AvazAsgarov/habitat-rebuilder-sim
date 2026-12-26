/** Mistakes that beginners make. A robot may lose its load, but it must never get stuck for good. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { landingPoint } from '../robots/placing';
import type { RobotDefinition } from '../robots/types';
import { tiltAngle } from '../shared/math';
import {
  BUMPER,
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  WALL_HEIGHT,
  type StartPose,
} from '../spec/field';
import { BLOCK } from '../spec/pieces';
import { collect, loadAhead, lying, Pilot, run, standing } from './testing';
import { IDLE, type PieceStart } from './types';
import { PhysicsWorld } from './world';

const START: StartPose = { x: -1, z: 1, heading: 0 };
const TO_CONTAINERS = Math.PI / 2;
const TO_WALL = Math.PI;

interface Mistake {
  readonly pieces?: (robot: RobotDefinition) => PieceStart[];
  readonly start?: (ahead: number) => StartPose;
  readonly act: (pilot: Pilot, robot: RobotDefinition) => void;
}

const ahead = (robot: RobotDefinition): number => START.x + landingPoint(robot)[0];
const grab = (pilot: Pilot): void => {
  pilot.goTo('pickup-block');
  pilot.setGrip(true);
  pilot.wait(1);
  pilot.goTo('carry');
  pilot.drive(1, 0, 0.5);
};

/** Backs off, and tries the other way when something is behind. Returns the longest way. */
const getAway = (pilot: Pilot): number =>
  Math.max(
    ...[-0.7, 0.7].map((power) => {
      const [x, , z] = pilot.robot.position;
      pilot.drive(1.2, power);
      const { position } = pilot.robot;
      return Math.hypot(position[0] - x, position[2] - z);
    }),
  );

const mistakes: Record<string, Mistake> = {
  'drives into the bumper with its hand down': {
    start: () => ({ ...START, z: BUMPER.centerZ + 0.8, heading: TO_CONTAINERS }),
    act: (pilot) => {
      pilot.goTo('pickup-block');
      pilot.drive(2.5, 1);
    },
  },
  'closes on two blocks side by side': {
    pieces: (robot) =>
      [-1, 1].map((side) =>
        standing('block', ahead(robot), START.z + side * (BLOCK.radius + 0.0005)),
      ),
    act: grab,
  },
  'closes on a fallen cone': {
    pieces: (robot) => [lying('cone', ahead(robot), START.z, 0.031)],
    act: grab,
  },
  'presses its hand on the rim of a container and turns': {
    start: (reach) => {
      const [x, , z] = CONTAINER_SPOTS[1]!.position;
      return { x, z: z + CONTAINER.topWidth / 2 + reach, heading: TO_CONTAINERS };
    },
    act: (pilot) => {
      pilot.goTo('pickup-block');
      pilot.wait(1);
      pilot.setGrip(true);
      pilot.drive(1, 0, 0.6);
    },
  },
  'crosses the bumper at an angle at full speed with its load': {
    pieces: (robot) => loadAhead(robot, START),
    act: (pilot, robot) => {
      collect(pilot, robot);
      pilot.turnTo(TO_CONTAINERS + 0.7);
      pilot.drive(2, 1);
      pilot.drive(1, 1, 1);
    },
  },
  'opens and closes again and again while it drives with its load': {
    pieces: (robot) => loadAhead(robot, START),
    act: (pilot, robot) => {
      collect(pilot, robot);
      for (let i = 0; i < 12; i++) {
        pilot.grip = !pilot.grip;
        pilot.drive(0.1, i % 2 ? 1 : -1, 0.5);
      }
    },
  },
};

const cases = ROBOTS.flatMap((robot) =>
  Object.entries(mistakes).map(([mistake, setup]) => ({ name: robot.name, robot, mistake, setup })),
);

test.each(cases)('$name $mistake', async ({ robot, setup }) => {
  const { pieces, start, act } = setup;
  const pose = start?.(landingPoint(robot)[0]) ?? START;
  const world = await PhysicsWorld.create({
    pieces: pieces?.(robot) ?? [],
    robots: [{ team: 'blue', robotId: robot.id, pose }],
  });
  let [fastest, lowest, tilt] = [0, Infinity, 0];
  /** Pieces behind the wall, and how high they were when they got there. */
  const behindWall = new Map<number, number>();
  const pilot = new Pilot(world, 'blue', () => {
    for (const { id, speed, position } of world.observe().pieces) {
      const [x, y, z] = position;
      fastest = Math.max(fastest, speed);
      lowest = Math.min(lowest, y);
      const isBehindWall = Math.max(Math.abs(x), Math.abs(z)) > FIELD_SIZE / 2;
      if (isBehindWall && !behindWall.has(id)) behindWall.set(id, y);
    }
    tilt = Math.max(tilt, tiltAngle(pilot.robot.rotation));
  });
  act(pilot, robot);
  pilot.wait(1);
  expect(fastest, 'no piece is shot away').toBeLessThan(3);
  expect(lowest, 'no piece goes through the mat').toBeGreaterThan(0);
  // The top of a stack in the hand is higher than the wall. In a crash it can tip over the wall.
  for (const height of behindWall.values()) expect(height).toBeGreaterThan(WALL_HEIGHT);
  expect(world.returned, 'no piece gets out in another way').toBeLessThanOrEqual(behindWall.size);
  expect(tilt, 'the robot stays on its wheels').toBeLessThan(0.5);
  pilot.goTo('carry');
  expect(getAway(pilot)).toBeGreaterThan(0.3);
  world.dispose();
});

/** Drives a loaded robot into the wall at full speed, and holds the key for so long afterwards. */
async function hitWall(robot: RobotDefinition, power: number, hold: number) {
  const world = await PhysicsWorld.create({
    pieces: loadAhead(robot, START),
    robots: [{ team: 'blue', robotId: robot.id, pose: START }],
  });
  const pilot = new Pilot(world);
  collect(pilot, robot);
  pilot.turnTo(TO_WALL);
  const touchesWall = () => world.observe().contacts.some(({ a, b }) => /perimeter/.test(a + b));
  for (let i = 0; i < 4 * world.rate && !touchesWall(); i++) pilot.step(power);
  expect(touchesWall()).toBe(true);
  // A robot that rears up holds its load higher than the wall, so some of it may fall over the wall.
  let throughWall = 0;
  for (let i = 0; i < (hold + 1) * world.rate; i++) {
    const { returned } = world;
    const top = Math.max(...world.observe().pieces.map(({ position }) => position[1]));
    pilot.step(i < hold * world.rate ? power : 0);
    if (world.returned > returned && top < WALL_HEIGHT) throughWall += 1;
  }
  return { world, pilot, throughWall };
}

const gentle = ROBOTS.flatMap((robot) => [
  { name: robot.name, robot, how: 'at full speed and lets go', power: 1, hold: 0 },
  { name: robot.name, robot, how: 'at half speed and pushes on', power: 0.5, hold: 2 },
]);
test.each(gentle)('$name hits the wall $how: it stays on its wheels', async (options) => {
  const { world, pilot } = await hitWall(options.robot, options.power, options.hold);
  expect(tiltAngle(pilot.robot.rotation)).toBeLessThan(0.02);
  world.dispose();
});

/** The wheels push at the floor and the wall holds the raised hand, so the front may lift off. */
test.each(ROBOTS)('$name pushes on at full power: a rescue sets it up again', async (robot) => {
  const { world, pilot, throughWall } = await hitWall(robot, 1, 2);
  expect(throughWall).toBe(0);
  expect(Math.abs(pilot.robot.position[0])).toBeLessThan(FIELD_SIZE / 2);
  world.rescue('blue');
  run(world, 6, IDLE);
  expect(tiltAngle(pilot.robot.rotation)).toBeLessThan(0.02);
  expect(getAway(pilot)).toBeGreaterThan(0.3);
  world.dispose();
});
