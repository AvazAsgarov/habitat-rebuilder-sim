import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { fromAxisAngle, tiltAngle, type Vec3 } from '../../shared/math';
import { IDLE, type RobotCommand, type RobotState } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { BUMPER } from '../../spec/field';
import { degrees } from '../../spec/units';
import { ArmDriver } from '../arm-driver';
import type { Action } from '../types';
import { FallenWatch } from './fallen';

const DT = 1 / 120;

const leaning = (angle: number, rescueIn: number | null = null): RobotState =>
  ({ rotation: fromAxisAngle([1, 0, 0], degrees(angle)), rescueIn }) as unknown as RobotState;

/** Whether the hint shows after a robot has leaned like this for so many seconds. */
function lean(watch: FallenWatch, angle: number, seconds: number): boolean {
  for (let i = 0; i < Math.round(seconds / DT); i++) watch.update(leaning(angle), DT);
  return watch.hasFallen;
}

test('a robot that lies on its side for a second gets the hint', () => {
  expect(lean(new FallenWatch(), 90, 0.95)).toBe(false);
  expect(lean(new FallenWatch(), 90, 1.05)).toBe(true);
  expect(lean(new FallenWatch(), 180, 1.05)).toBe(true);
});

test('no hint for a robot that only leans, however long, or that tips up for a moment', () => {
  expect(lean(new FallenWatch(), 50, 20)).toBe(false);
  const watch = new FallenWatch();
  for (let i = 0; i < 5; i++) {
    expect(lean(watch, 80, 0.8)).toBe(false);
    expect(lean(watch, 10, 0.1)).toBe(false);
  }
});

test('the hint stays while the robot wobbles and goes when it stands or gets help', () => {
  const watch = new FallenWatch();
  expect(lean(watch, 80, 1.05)).toBe(true);
  expect(lean(watch, 55, 0.5)).toBe(true);
  expect(lean(watch, 80, 0.1)).toBe(true);
  expect(watch.update(leaning(20), DT)).toBe(false);
  expect(lean(watch, 80, 1.05)).toBe(true);
  expect(watch.update(leaning(80, 2.9), DT)).toBe(false);
  // Set down again on its side, it has to lie there for a whole second first.
  expect(lean(watch, 80, 0.95)).toBe(false);
});

test('going back brings the same hint at the same moment', () => {
  const watch = new FallenWatch();
  lean(watch, 90, 0.6);
  const memory = watch.save();
  expect(lean(watch, 90, 0.5)).toBe(true);
  watch.restore(memory);
  expect(watch.hasFallen).toBe(false);
  expect(lean(watch, 90, 0.3)).toBe(false);
  expect(lean(watch, 90, 0.2)).toBe(true);
});

/** Lets a real robot do something for some seconds. Tells how far it leaned and what the watch said. */
function watchRobot(
  world: PhysicsWorld,
  watch: FallenWatch,
  seconds: number,
  order: (robot: RobotState) => RobotCommand = () => IDLE,
) {
  let farthest = 0;
  let wasShown = false;
  for (let i = 0; i < seconds * world.rate; i++) {
    world.step({ blue: order(world.observe().robots[0]!) });
    const robot = world.observe().robots[0]!;
    farthest = Math.max(farthest, tiltAngle(robot.rotation) / degrees(1));
    wasShown = watch.update(robot, 1 / world.rate) || wasShown;
  }
  return { farthest, wasShown };
}

const create = (robotId: string, z: number, heading: number) =>
  PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId, pose: { x: -1, z, heading } }],
  });

test.each(ROBOTS)('$name over the bumper and back at full speed: no hint', async (robot) => {
  const world = await create(robot.id, BUMPER.centerZ + 0.6, Math.PI / 2);
  const watch = new FallenWatch();
  const driver = new ArmDriver(robot, 'medium', 'full');
  for (const key of ['forward', 'back', 'forward'] as const) {
    const input = { held: new Set([key]), pressed: new Set<Action>() };
    const { farthest, wasShown } = watchRobot(world, watch, 2, (now) =>
      driver.update(input, now, 1 / world.rate),
    );
    // It really was on the bumper.
    expect(farthest).toBeGreaterThan(5);
    expect(farthest).toBeLessThan(35);
    expect(wasShown).toBe(false);
  }
  world.dispose();
});

const SIDES: readonly (readonly [string, Vec3, number])[] = [
  ['back', [0, 0, 1], 150],
  ['nose', [0, 0, 1], -105],
  ['side', [1, 0, 0], 100],
];
const falls = ROBOTS.flatMap(({ id, name }) =>
  SIDES.map(([place, axis, angle]) => ({ id, name, place, axis, angle })),
);

test.each(falls)('$name on its $place: the hint comes, and a rescue ends it', async (fall) => {
  const world = await create(fall.id, 0.9, 0);
  const watch = new FallenWatch();
  const rotation = fromAxisAngle(fall.axis, degrees(fall.angle));
  world['robots'][0]!.body.carry({ position: [-1, 0.4, 0.9], rotation }, []);
  watchRobot(world, watch, 2.5);
  expect(watch.hasFallen).toBe(true);
  world.rescue('blue');
  expect(watchRobot(world, watch, 6).wasShown).toBe(false);
  world.dispose();
});
