import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { fromAxisAngle, fromHeading, multiply, tiltAngle } from '../shared/math';
import { createWorld } from '../sim';
import type { Breakable, RobotState } from '../sim/types';
import { PhysicsWorld } from '../sim/world';
import type { StartPose } from '../spec/field';
import { degrees } from '../spec/units';
import { AntiTip } from './anti-tip';
import { ArmDriver } from './index';
import type { Action, Pace } from './types';

/** Drives into the side wall for three seconds. Returns the most tilt, in degrees. */
async function tiltAtWall(
  robot: RobotDefinition,
  pace: Pace,
  pose: Action,
  start: StartPose,
  broken: readonly Breakable[] = [],
) {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose: start }],
    breakdowns: broken.length > 0,
  });
  const hits = world['robots'][0]!['hits'];
  hits?.load({ ...hits.save(), broken });
  const driver = new ArmDriver(robot, 'medium', pace);
  let most = 0;
  const run = (seconds: number, held: Action[], pressed: Action[] = []) => {
    for (let i = 0; i < seconds * world.rate; i++) {
      const input = { held: new Set(held), pressed: new Set(i === 0 ? pressed : []) };
      const state = world.observe().robots[0]!;
      world.step({ blue: driver.update(input, state, 1 / world.rate) });
      most = Math.max(most, tiltAngle(state.rotation));
    }
  };
  run(2, [], [pose]);
  run(3, ['forward']);
  world.dispose();
  return most / degrees(1);
}

const cases = ROBOTS.flatMap((robot) =>
  (['normal', 'full'] as const).flatMap((pace) =>
    (['pose:carry', 'pose:place-cone'] as const).map((pose) => ({
      name: robot.name,
      robot,
      pace,
      pose,
    })),
  ),
);

const atTheWall = { x: -1, z: 1.2, heading: degrees(-90) };
const withRunUp = { x: -1, z: 0.7, heading: degrees(-83) };

test.each(cases)('$name does not fall over at a wall, $pace, $pose', async (options) => {
  const { robot, pace, pose } = options;
  for (const start of [atTheWall, withRunUp]) {
    expect(await tiltAtWall(robot, pace, pose, start)).toBeLessThan(35);
  }
});

test.each(ROBOTS)('$name does not fall over at a wall without a chain either', async (robot) => {
  for (const chain of ['left-front-chain', 'left-rear-chain'] as const) {
    for (const pose of ['pose:carry', 'pose:place-cone'] as const) {
      expect(await tiltAtWall(robot, 'full', pose, atTheWall, [chain]), chain).toBeLessThan(35);
    }
  }
});

/** Times that the program takes over while a key is held down at the wall for eight seconds. */
async function takeOvers(
  robot: RobotDefinition,
  pace: Pace,
  pose: Action,
  key: 'forward' | 'back',
) {
  const world = await createWorld({
    pieces: [],
    robots: [
      {
        team: 'blue',
        robotId: robot.id,
        pose: { x: -1.3, z: 0.85, heading: degrees(key === 'forward' ? 180 : 0) },
      },
    ],
  });
  const driver = new ArmDriver(robot, 'medium', pace);
  const drive = (held: Action[], pressed: Action[] = []) => {
    const input = { held: new Set(held), pressed: new Set(pressed) };
    const order = driver.update(input, world.observe().robots[0]!, 1 / world.rate);
    world.step({ blue: order });
    return order.forward * (key === 'forward' ? 1 : -1);
  };
  drive([], [pose]);
  for (let i = 0; i < 2 * world.rate; i++) drive([]);
  let times = 0;
  let last = 0;
  for (let i = 0; i < 8 * world.rate; i++) {
    const power = drive([key]);
    if (power < 0 && last >= 0) times++;
    last = power;
  }
  world.dispose();
  return times;
}

test.each(cases)('$name does not hammer at a wall, $pace, $pose', async (options) => {
  const { robot, pace, pose } = options;
  for (const key of ['forward', 'back'] as const) {
    expect(await takeOvers(robot, pace, pose, key), key).toBeLessThanOrEqual(2);
  }
});

const tilted = (nose: number, heading = 0.7) => ({
  rotation: multiply(fromHeading(heading), fromAxisAngle([0, 0, 1], degrees(nose))),
});

test('drives back under a robot that rears up, until it is down again', () => {
  const antiTip = new AntiTip();
  const power = (nose: number) => antiTip.power(tilted(nose) as RobotState);
  // As much as on the bumper.
  expect(power(20)).toBeNull();
  expect(power(26)).toBe(-1);
  expect(power(15)).toBe(-1);
  expect(power(5)).toBeNull();
  expect(power(20)).toBeNull();
  // The same with its back in the air.
  expect(power(-26)).toBe(1);
  expect(power(-15)).toBe(1);
  antiTip.forget();
  expect(power(-20)).toBeNull();
});

test('leaves the wheels to the player once the robot has fallen', () => {
  const antiTip = new AntiTip();
  expect(antiTip.power(tilted(60) as RobotState)).toBe(-1);
  expect(antiTip.power(tilted(80) as RobotState)).toBeNull();
});

test('knows after going back where the robot reared up', () => {
  const antiTip = new AntiTip();
  const robot = { ...tilted(26), position: [0, 0, 0] } as unknown as RobotState;
  antiTip.power(robot);
  const saved = antiTip.save();
  expect(antiTip.most(1, robot)).toBeLessThan(1);
  antiTip.forget();
  expect(antiTip.most(1, robot)).toBe(1);
  antiTip.restore(saved);
  expect(antiTip.most(1, robot)).toBeLessThan(1);
  expect(antiTip.power({ ...robot, ...tilted(15) })).toBe(-1);
});
