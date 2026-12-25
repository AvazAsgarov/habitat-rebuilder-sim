/** A real robot counts the turns of its motors and adds power where it gets too slow. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { createWorld } from '../sim';
import { headingOf, rotate } from '../shared/math';
import type { RobotCommand, RobotState } from '../sim/types';
import { BUMPER } from '../spec/field';
import { degrees } from '../spec/units';
import { ArmDriver } from './index';
import type { Action, Pace } from './types';

/** The front wheels stand just before the bumper. */
const AGAINST_IT = 0.3;

async function atTheBumper(
  robot: RobotDefinition,
  slant: number,
  back: boolean,
  z = AGAINST_IT,
  pace: Pace = 'full',
) {
  const travel = Math.PI / 2 + (slant * Math.PI) / 180;
  const heading = back ? travel + Math.PI : travel;
  const world = await createWorld({
    pieces: [],
    robots: [
      { team: 'blue', robotId: robot.id, pose: { x: -1.1, z: BUMPER.centerZ + z, heading } },
    ],
  });
  const driver = new ArmDriver(robot, 'medium', pace);
  const state = (): RobotState => world.observe().robots[0]!;
  const step = (...held: Action[]): RobotCommand => {
    const input = { held: new Set(held), pressed: new Set<Action>() };
    const command = driver.update(input, state(), 1 / world.rate);
    world.step({ blue: command });
    return command;
  };
  return { world, state, step };
}

const cases = ROBOTS.flatMap((robot) =>
  ([0, 30] as const).flatMap((slant) =>
    (['forward', 'back'] as const).map((key) => ({ name: robot.name, robot, slant, key })),
  ),
);

test.each(cases)('$name creeps over the bumper, $key, $slant degrees askew', async (options) => {
  const { robot, slant, key } = options;
  const { world, state, step } = await atTheBumper(robot, slant, key === 'back');
  const isOver = () => state().position[2] < BUMPER.centerZ - 0.35;
  let seconds = 0;
  let fastest = 0;
  for (; !isOver() && seconds < 6; seconds += 1 / world.rate) {
    step(key, 'slow');
    fastest = Math.max(fastest, Math.hypot(...state().velocity));
  }
  world.dispose();
  expect(seconds).toBeLessThan(5);
  // It is still the slow mode: it does not jump off the other side.
  expect(fastest).toBeLessThan(0.75);
});

const PACES: readonly Pace[] = ['calm', 'normal'];

test.each(PACES)('at %s pace someone who only taps gets onto the bumper too', async (pace) => {
  const { world, state, step } = await atTheBumper(ROBOTS[0]!, 0, false, AGAINST_IT, pace);
  for (let i = 0; i < 6 * world.rate; i++) {
    // 0.14 s down, 0.2 s up.
    if (i % 41 < 17) step('forward');
    else step();
  }
  const across = state().position[2] - BUMPER.centerZ;
  world.dispose();
  expect(across).toBeLessThan(0.1);
});

const astride = ROBOTS.flatMap((robot) =>
  PACES.flatMap((pace) => [90, -90].map((slant) => ({ name: robot.name, robot, pace, slant }))),
);

test.each(astride)('$name turns off the bumper at $pace pace, $slant', async (options) => {
  const { robot, pace, slant } = options;
  // Two wheels on each side: whoever turned on the bumper may end like this.
  const { world, state, step } = await atTheBumper(robot, slant, false, 0, pace);
  const isStraight = () => Math.abs(Math.cos(headingOf(state().rotation))) < 0.25;
  let seconds = 0;
  for (; !isStraight() && seconds < 4; seconds += 1 / world.rate) step('left');
  world.dispose();
  expect(seconds).toBeLessThan(3.5);
});

test.each(ROBOTS)('$name does not strain against a wall in slow mode', async (robot) => {
  const world = await createWorld({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose: { x: 0, z: 1.35, heading: -Math.PI / 2 } }],
  });
  const driver = new ArmDriver(robot, 'medium', 'calm');
  const held = new Set<Action>(['forward', 'slow']);
  const orders: number[] = [];
  const uprights: number[] = [];
  for (let i = 0; i < 3 * world.rate; i++) {
    const state = world.observe().robots[0]!;
    uprights.push(rotate(state.rotation, [0, 1, 0])[1]);
    const blue = driver.update({ held, pressed: new Set() }, state, 1 / world.rate);
    world.step({ blue });
    orders.push(blue.forward);
  }
  world.dispose();
  expect(Math.max(...orders)).toBeLessThanOrEqual(0.55);
  // In the end it gives what the key asks for. The bars of a lift throw the robot back again and
  // again, and then it gives nothing.
  const hasLift = robot.joints.some(({ drive }) => drive.type === 'link');
  expect(orders.at(-1)).toBeCloseTo(hasLift ? 0 : 0.2, 5);
  // It leans on the wall for a moment, and stands again once the program has given up.
  expect(Math.min(...uprights)).toBeGreaterThan(Math.cos(degrees(5)));
  expect(Math.min(...uprights.slice(-world.rate))).toBeGreaterThan(Math.cos(degrees(1)));
});

test('slow mode does not push a parked robot across the field', async () => {
  const [x, z] = [-0.9, 0.9];
  const world = await createWorld({
    pieces: [],
    robots: [
      { team: 'blue', robotId: ROBOTS[0]!.id, pose: { x, z, heading: 0 } },
      { team: 'red', robotId: ROBOTS[0]!.id, pose: { x: x + 0.75, z, heading: Math.PI / 2 } },
    ],
  });
  const driver = new ArmDriver(ROBOTS[0]!, 'medium', 'calm');
  const input = { held: new Set<Action>(['forward', 'slow']), pressed: new Set<Action>() };
  for (let i = 0; i < 4 * world.rate; i++) {
    world.step({ blue: driver.update(input, world.observe().robots[0]!, 1 / world.rate) });
  }
  const pushed = world.observe().robots[1]!.position[0] - (x + 0.75);
  world.dispose();
  expect(pushed).toBeLessThan(0.3);
});

test.each([
  { name: 'slow mode', keys: ['forward', 'slow'], most: 0.33 },
  { name: 'calm pace', keys: ['forward'], most: 0.95 },
] as const)('$name: after a rescue the robot starts as softly as ever', async ({ keys, most }) => {
  const { world, state, step } = await atTheBumper(ROBOTS[0]!, 0, false, 1, 'calm');
  for (let i = 0; i < 0.2 * world.rate; i++) step(...keys);
  world.rescue('blue');
  step(...keys);
  while (state().rescueIn !== null) expect(step(...keys).forward).toBe(0);
  let fastest = 0;
  for (let i = 0; i < 0.8 * world.rate; i++) {
    step(...keys);
    fastest = Math.max(fastest, Math.hypot(...state().velocity));
  }
  world.dispose();
  expect(fastest).toBeGreaterThan(most / 2);
  expect(fastest).toBeLessThan(most);
});

test('on the flat mat the keys give the same power as without it', async () => {
  const { world, step } = await atTheBumper(ROBOTS[0]!, 90, false, 0.9);
  for (let i = 0; i < world.rate; i++) {
    expect(Math.abs(step('forward', 'slow').forward)).toBeLessThan(0.21);
  }
  for (let i = 0; i < world.rate; i++) step();
  expect(step().forward).toBe(0);
  world.dispose();
});
