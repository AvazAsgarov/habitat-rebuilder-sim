import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { fromAxisAngle, fromHeading, multiply, tiltAngle } from '../shared/math';
import { createWorld } from '../sim';
import type { RobotState } from '../sim/types';
import { degrees } from '../spec/units';
import { AntiTip } from './anti-tip';
import { ArmDriver } from './index';
import type { Action, Pace } from './types';

/** Drives at the far wall for three seconds with the arm up. Returns the most tilt, in degrees. */
async function tiltAtWall(robot: RobotDefinition, pace: Pace, pose: Action, heading: number) {
  const world = await createWorld({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose: { x: -1, z: 1.2, heading } }],
  });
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

const headings = [-90, -83].map(degrees);
const cases = ROBOTS.flatMap((robot) =>
  (['calm', 'normal'] as const).flatMap((pace) =>
    (['pose:carry', 'pose:place-cone'] as const).map((pose) => ({
      name: robot.name,
      robot,
      pace,
      pose,
    })),
  ),
);

test.each(cases)('$name does not fall over at a wall, $pace, $pose', async (options) => {
  const { robot, pace, pose } = options;
  for (const heading of headings) {
    expect(await tiltAtWall(robot, pace, pose, heading)).toBeLessThan(35);
  }
});

const tilted = (nose: number, heading = 0.7) => ({
  rotation: multiply(fromHeading(heading), fromAxisAngle([0, 0, 1], degrees(nose))),
});

test('takes the power off a robot that rears up, until it is down again', () => {
  const antiTip = new AntiTip();
  const holds = (nose: number, way: number) => antiTip.holds(tilted(nose) as RobotState, way);
  // As much as on the bumper.
  expect(holds(20, 1)).toBe(false);
  expect(holds(26, 1)).toBe(true);
  expect(holds(15, 1)).toBe(true);
  // Backwards it comes down.
  expect(holds(15, -1)).toBe(false);
  expect(holds(5, 1)).toBe(false);
  expect(holds(20, 1)).toBe(false);
  // The same with its back in the air.
  expect(holds(-26, 1)).toBe(false);
  expect(holds(-26, -1)).toBe(true);
  antiTip.forget();
  expect(holds(-20, -1)).toBe(false);
});
