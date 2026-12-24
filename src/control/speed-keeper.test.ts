/** A real robot counts the turns of its motors and adds power where it gets too slow. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { createWorld } from '../sim';
import type { RobotCommand, RobotState } from '../sim/types';
import { BUMPER } from '../spec/field';
import { ArmDriver } from './index';
import type { Action } from './types';

/** The front wheels stand just before the bumper. */
const AGAINST_IT = 0.3;

async function atTheBumper(robot: RobotDefinition, slant: number, back: boolean, z = AGAINST_IT) {
  const travel = Math.PI / 2 + (slant * Math.PI) / 180;
  const heading = back ? travel + Math.PI : travel;
  const world = await createWorld({
    pieces: [],
    robots: [
      { team: 'blue', robotId: robot.id, pose: { x: -1.1, z: BUMPER.centerZ + z, heading } },
    ],
  });
  const driver = new ArmDriver(robot, 'medium');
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

test('on the flat mat the keys give the same power as without it', async () => {
  const { world, step } = await atTheBumper(ROBOTS[0]!, 90, false, 0.9);
  for (let i = 0; i < world.rate; i++) {
    expect(Math.abs(step('forward', 'slow').forward)).toBeLessThan(0.21);
  }
  for (let i = 0; i < world.rate; i++) step();
  expect(step().forward).toBe(0);
  world.dispose();
});
