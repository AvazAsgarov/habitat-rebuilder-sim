import { expect, test } from 'vitest';
import { ArmDriver, KEYS } from '../../control';
import type { Action } from '../../control/types';
import { getRobot, ROBOTS } from '../../robots';
import type { RobotDefinition } from '../../robots/types';
import { createWorld } from '../../sim';
import { loadAhead, Pilot } from '../../sim/testing';
import type { PhysicsWorld } from '../../sim/world';
import { keyFor } from './key-names';
import { recipeKeys } from './recipe-keys';

const keys = (robotId: string, level: 'easy' | 'hard'): string[] =>
  recipeKeys(getRobot(robotId), level).map((step) =>
    step.map((press) => press.join('+')).join(' '),
  );

test('with ready positions the number keys do the work', () => {
  expect(keys('class-bot-plus', 'easy').slice(0, 2)).toEqual(['1 Space 3', '4 Space 3']);
  expect(keys('tree-lifter', 'easy')[1]).toBe('6 Space 1 Space 3');
  expect(keys('roller-tube', 'easy')[1]).toBe('1 3');
});

test('by hand the arm goes up and down, and closed rollers turn on the way down', () => {
  expect(keys('class-bot-plus', 'hard')[0]).toBe('Q Space E');
  expect(keys('tree-lifter', 'hard')[1]).toBe('Q Space Q Space E');
  expect(keys('roller-tube', 'hard')).toEqual(['Q Space R E', 'R+Q E', 'R+Q E', 'Q Space E']);
});

const START = { x: -0.8, z: 0.9, heading: 0 };
/** Long enough for the rollers to pull a piece all the way in. */
const ROLL_SECONDS = 2.5;

/** Collects the pieces of one trip with nothing but the keys that the help shows. */
async function collectByHand(robot: RobotDefinition): Promise<number[]> {
  const world = (await createWorld({
    pieces: loadAhead(robot, START),
    robots: [{ team: 'blue', robotId: robot.id, pose: START }],
  })) as PhysicsWorld;
  const pilot = new Pilot(world);
  const driver = new ArmDriver(robot, 'hard');
  const joint = robot.keys.hand[0].joints[0]!;
  const height = (): number => pilot.robot.joints[joint]!.target;
  const press = (names: readonly string[], seconds: number, done = (): boolean => false): void => {
    const held = new Set(names.map(actionOf));
    for (let i = 0; i < seconds * world.rate && !done(); i++) {
      const pressed = i === 0 ? held : new Set<Action>();
      const command = driver.update({ held, pressed }, pilot.robot, 1 / world.rate);
      pilot.grip = command.grip;
      world.step({ blue: command });
    }
  };

  pilot.goTo('carry');
  const all = recipeKeys(robot, 'hard');
  const trip = robot.recipe.slice(
    0,
    robot.recipe.findIndex(({ over }) => over === 'container'),
  );
  trip.forEach((step, id) => {
    const [x, , z] = world.observe().pieces[id]!.position;
    pilot.reach([x, z]);
    const heights = step.press.flatMap((name) =>
      name === 'grip' ? [] : robot.poses[name].joints[joint]!,
    );
    for (const names of all[id]!) {
      if (names.includes('E')) press(names, 3, () => height() >= heights[0]!);
      if (names.includes('Q')) press(names, 3, () => height() <= heights[0]!);
      if (names.includes('E') || names.includes('Q')) heights.shift();
      if (names.includes('R')) press(['R'], ROLL_SECONDS);
      else press(names.includes('Space') ? names : [], 0.6);
    }
  });
  const heights = world
    .observe()
    .pieces.slice(0, trip.length)
    .map(({ position }) => position[1]);
  world.dispose();
  return heights;
}

const actionOf = (name: string): Action =>
  Object.values(KEYS).find((action) => keyFor(action) === name)!;

test.each(ROBOTS)('$name lifts its whole load with the keys shown for Hard', async (robot) => {
  for (const height of await collectByHand(robot)) expect(height).toBeGreaterThan(0.15);
});
