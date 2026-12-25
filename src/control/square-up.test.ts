/** The bumper pushes a slanted robot along. At the gentle paces the robot turns square by itself. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { createWorld } from '../sim';
import { headingOf, sub, wrapAngle } from '../shared/math';
import type { RobotState } from '../sim/types';
import { BUMPER, type StartPose } from '../spec/field';
import { degrees } from '../spec/units';
import { ArmDriver } from './index';
import type { Action, Pace } from './types';

async function place(robot: RobotDefinition, pace: Pace, pose: StartPose) {
  const world = await createWorld({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose }],
  });
  const driver = new ArmDriver(robot, 'medium', pace);
  const state = (): RobotState => world.observe().robots[0]!;
  const order = (...held: Action[]) =>
    driver.update({ held: new Set(held), pressed: new Set() }, state(), 1 / world.rate);
  return { world, state, order };
}

/** Holds a key until the robot has moved by 10 cm or turned by 20 degrees. Returns the seconds. */
async function hold(robot: RobotDefinition, pace: Pace, pose: StartPose, key: Action) {
  const { world, state, order } = await place(robot, pace, pose);
  for (let i = 0; i < 60; i++) world.step({ blue: order() });
  const start = state();
  const isElsewhere = () => {
    const { position, rotation } = state();
    const turned = wrapAngle(headingOf(rotation) - headingOf(start.rotation));
    return Math.hypot(...sub(position, start.position)) > 0.1 || Math.abs(turned) > degrees(20);
  };
  let seconds = 0;
  for (; !isElsewhere() && seconds < 5; seconds += 1 / world.rate) world.step({ blue: order(key) });
  world.dispose();
  return seconds;
}

const cases = ROBOTS.flatMap((robot) =>
  (['calm', 'normal'] as const).flatMap((pace) =>
    ([60, -60] as const).map((slant) => ({ name: robot.name, robot, pace, slant })),
  ),
);

test.each(cases)('$name crosses at $pace pace, $slant degrees askew', async (options) => {
  const { robot, pace, slant } = options;
  const pose = {
    x: slant < 0 ? -1.4 : -0.6,
    z: BUMPER.centerZ + 0.5,
    heading: degrees(90 + slant),
  };
  const { world, state, order } = await place(robot, pace, pose);
  const isOver = () => state().footprint.every(([, z]) => z < BUMPER.centerZ - BUMPER.width / 2);
  let seconds = 0;
  for (; !isOver() && seconds < 6; seconds += 1 / world.rate)
    world.step({ blue: order('forward') });
  world.dispose();
  expect(seconds).toBeLessThan(5);
});

test('a robot along the bumper turns first and drives then, but the player decides', async () => {
  const pose = { x: -1, z: BUMPER.centerZ, heading: degrees(20) };
  const { world, order } = await place(ROBOTS[0]!, 'calm', pose);
  expect(order().turn).toBe(0);
  expect(order('forward')).toMatchObject({ forward: 0, turn: 0.35 });
  expect(order('forward', 'right').turn).toBeLessThan(0);
  world.dispose();
});

test.each(['calm', 'normal'] as const)(
  'at %s pace W with a turn key frees a robot along the bumper',
  async (pace) => {
    const pose = { x: -0.9, z: BUMPER.centerZ, heading: 0 };
    const { world, state, order } = await place(ROBOTS[0]!, pace, pose);
    const isOff = () =>
      state().footprint.every(
        ([, z]) => z > BUMPER.centerZ + BUMPER.width / 2 || z < BUMPER.centerZ - BUMPER.width / 2,
      );
    const isAcross = () => Math.abs(Math.cos(headingOf(state().rotation))) < 0.3;
    let seconds = 0;
    for (; !isAcross() && seconds < 5; seconds += 1 / world.rate)
      world.step({ blue: order('forward', 'left') });
    for (; !isOff() && seconds < 8; seconds += 1 / world.rate)
      world.step({ blue: order('forward') });
    world.dispose();
    expect(seconds).toBeLessThan(6);
  },
);

const corners = ROBOTS.flatMap((robot) =>
  (['calm', 'normal'] as const).flatMap((pace) =>
    (['forward', 'back'] as const).map((key) => ({ name: robot.name, robot, pace, key })),
  ),
);

test.each(corners)('$name with a corner on the bumper obeys: $pace, $key', async (options) => {
  const { robot, pace, key } = options;
  for (const heading of [-35, -20, -8, 8, 20, 35].map(degrees)) {
    const { world, state } = await place(robot, pace, { x: -0.9, z: 0.8, heading });
    const corner = Math.min(...state().footprint.map(([, z]) => z));
    const z = 0.8 - corner + BUMPER.centerZ + BUMPER.width / 2 - 0.02;
    world.dispose();
    expect(await hold(robot, pace, { x: -0.9, z, heading }, key)).toBeLessThan(2.5);
  }
});

test('beside the bumper and at full pace it goes where it points', async () => {
  const beside = { x: -1, z: BUMPER.centerZ + 0.6, heading: degrees(20) };
  const calm = await place(ROBOTS[0]!, 'calm', beside);
  expect(calm.order('forward').turn).toBe(0);
  calm.world.dispose();
  const full = await place(ROBOTS[0]!, 'full', { ...beside, z: BUMPER.centerZ });
  expect(full.order('forward').turn).toBe(0);
  full.world.dispose();
});
