import { expect, test } from 'vitest';
import { ArmDriver, KEYS } from '../../control';
import type { Action } from '../../control/types';
import { getRobot, ROBOTS } from '../../robots';
import type { RobotDefinition } from '../../robots/types';
import type { Vec2, Vec3 } from '../../shared/math';
import { Pilot, standing } from '../../sim/testing';
import type { PieceState } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { CONTAINER, CONTAINER_SPOTS } from '../../spec/field';
import { BLOCK, CONE } from '../../spec/pieces';
import { aiming } from './aiming';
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

const [X, , Z] = CONTAINER_SPOTS[1]!.position;
/** Long enough for the rollers to pull a piece all the way in. */
const ROLL_SECONDS = 2.5;
const CLEAR_OF_TREE = CONTAINER.floor + 2 * BLOCK.height + CONE.height + 0.01;

/**
 * Builds one tree from the start of a match with nothing but what the help says for Hard. It aims by
 * the hand that a player sees, at the height and the distance written there, not by where it lands.
 */
async function buildByHand(robot: RobotDefinition): Promise<readonly PieceState[]> {
  const world = await PhysicsWorld.create({
    pieces: [
      standing('block', X, Z + 0.49),
      standing('block', X - 0.35, Z + 0.74),
      standing('cone', X + 0.4, Z + 0.79),
    ],
    robots: [
      { team: 'blue', robotId: robot.id, pose: { x: X, z: Z + 0.94, heading: Math.PI / 2 } },
    ],
  });
  const pilot = new Pilot(world);
  const driver = new ArmDriver(robot, 'hard');
  const joint = robot.keys.hand[0].joints[0]!;
  const height = (): number => pilot.robot.joints[joint]!.target;
  const hold = (names: readonly string[], seconds: number, done = (): boolean => false): void => {
    const held = new Set(names.map(actionOf));
    for (let i = 0; i < seconds * world.rate && !done(); i++) {
      const pressed = i === 0 ? held : new Set<Action>();
      const command = driver.update({ held, pressed }, pilot.robot, 1 / world.rate);
      pilot.grip = command.grip;
      world.step({ blue: command });
    }
  };
  /** Quickly most of the way, then slowly, and let go a little early: the arm does not stop at once. */
  const moveTo = (goal: number, names: readonly string[]): void => {
    const near = (margin: number) => () => Math.abs(height() - goal) < margin;
    hold(names, 3, near(0.12));
    hold([...names, 'Shift'], 3, near(0.03));
    hold([], 0.3);
  };
  /** Moves the arm until the hand is seen at a height, in metres above the floor. */
  const handTo = (goal: number): void => {
    const gap = (): number => goal - pilot.robot.toolPoint[1];
    const key = gap() > 0 ? 'E' : 'Q';
    hold([key], 3, () => Math.abs(gap()) < 0.04);
    hold([key, 'Shift'], 3, () => Math.abs(gap()) < 0.01);
    hold([], 0.3);
  };
  /** Stops where the hand that one sees is as far from the spot as the help says. */
  const stopAt = ([x, z]: Vec2, place: string): void => {
    const { position, toolPoint, landing } = pilot.robot;
    const ahead = ([px, , pz]: Vec3): number => Math.hypot(px - position[0], pz - position[2]);
    const [, short = '0'] = /about (\d+) cm short/.exec(place) ?? [];
    const beyond = ahead(landing) - ahead(toolPoint) - Number(short) / 100;
    const way = ahead([x, 0, z]);
    pilot.reach([x + ((x - position[0]) / way) * beyond, z + ((z - position[2]) / way) * beyond]);
  };
  const { intro, steps } = aiming(robot, 'hard');
  const [, above] = /hand is (\d+) cm higher than a cone/.exec(intro)!;
  const raised = CONE.height + Number(above) / 100;

  const waiting = { block: [0, 1], cone: [2] };
  recipeKeys(robot, 'hard').forEach((presses, index) => {
    const { over, press } = robot.recipe[index]!;
    const { place } = steps[index]!;
    handTo(raised);
    if (over === 'container') {
      pilot.park([X, Z + 0.75]);
      stopAt([X, Z], place);
    } else {
      const { position } = world.observe().pieces[waiting[over].shift()!]!;
      stopAt([position[0], position[2]], place);
    }
    const heights = press.flatMap((name) =>
      name === 'grip' || name === 'carry' ? [] : robot.poses[name].joints[joint]!,
    );
    for (const names of presses) {
      if (names.includes('E')) handTo(over === 'container' ? CLEAR_OF_TREE : raised);
      if (names.includes('Q')) moveTo(heights.shift()!, names);
      if (names.includes('R')) hold(['R'], ROLL_SECONDS);
      else hold(names.includes('Space') ? names : [], 0.6);
    }
    if (over === 'container') pilot.drive(0.8, -0.4);
  });
  pilot.wait(2);
  const { pieces } = world.observe();
  world.dispose();
  return [...pieces].sort((one, other) => one.position[1] - other.position[1]);
}

const actionOf = (name: string): Action =>
  Object.values(KEYS).find((action) => keyFor(action) === name)!;

const LEVELS = [BLOCK.height / 2, BLOCK.height * 1.5, BLOCK.height * 2 + CONE.height / 2];

test.each(ROBOTS)('$name builds a whole tree with the help for Hard', async (robot) => {
  const tree = await buildByHand(robot);
  expect(tree.map(({ kind }) => kind)).toEqual(['block', 'block', 'cone']);
  tree.forEach(({ position: [x, y, z] }, level) => {
    expect(Math.abs(y - CONTAINER.floor - LEVELS[level]!)).toBeLessThan(0.002);
    expect(Math.hypot(x - X, z - Z)).toBeLessThan(0.03);
  });
});
