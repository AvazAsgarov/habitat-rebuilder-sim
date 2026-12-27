/** The documents name the speeds of the robots in two tables, and this measures them again. */
import { expect, test } from 'vitest';
import { ArmDriver } from '../src/control';
import type { Action, Pace } from '../src/control/types';
import { getRobot, ROBOTS } from '../src/robots';
import { PUSHED_SPEED } from '../src/rules/limits';
import { drives, follow, isIdle, noEncounter } from '../src/rules/play/encounter';
import { StateView } from '../src/rules/state-view';
import { headingOf, wrapAngle } from '../src/shared/math';
import { totalMass } from '../src/sim/jolt/robot';
import { run } from '../src/sim/testing';
import { IDLE, type RobotCommand, type RobotState } from '../src/sim/types';
import { PhysicsWorld } from '../src/sim/world';
import { BUMPER, type StartPose } from '../src/spec/field';
import { read, rowsOf } from './tables';

const NOTES = read('design/physics-notes.md');
const PACES: readonly Pace[] = ['calm', 'normal', 'full'];
const ON_THE_MAT: StartPose = { x: -1.4, z: 0.9, heading: 0 };
const IN_THE_MIDDLE: StartPose = { x: 0, z: 0.9, heading: 0 };
const AT_THE_BUMPER: StartPose = { x: -0.6, z: 1.3, heading: Math.PI / 2 };

const speedOf = ({ velocity: [x, , z] }: RobotState): number => Math.hypot(x, z);
const turningOf = ({ yawRate }: RobotState): number => Math.abs(yawRate);
const inDegrees = (radians: number): number => (radians * 180) / Math.PI;

/** A robot alone on the field, with its hand up as on the way to the containers. */
async function robotAt(robotId: string, pose: StartPose): Promise<PhysicsWorld> {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId, pose }],
  });
  run(world, 0.5, { ...IDLE, pose: 'carry' });
  run(world, 0.7, IDLE);
  return world;
}

/** One column of a table: what the document says in the rows that somebody measured. */
function columnOf(heading: string, column: number, measured: Record<string, string>) {
  const rows = new Map(rowsOf(NOTES, heading).map(([name, ...cells]) => [name, cells]));
  return Object.fromEntries(Object.keys(measured).map((name) => [name, rows.get(name)?.[column]]));
}

/** Gives the motors one order for some seconds: the highest number, and that of the last half second. */
async function obey(
  robotId: string,
  pose: StartPose,
  seconds: number,
  order: Partial<RobotCommand>,
  numberOf: (robot: RobotState) => number,
) {
  const world = await robotAt(robotId, pose);
  const all = Array.from({ length: seconds * world.rate }, () => {
    world.step({ blue: { ...IDLE, ...order } });
    return numberOf(world.observe().robots[0]!);
  });
  const last = all.slice(-world.rate / 2);
  world.dispose();
  return { most: Math.max(...all), steady: last.reduce((sum, one) => sum + one) / last.length };
}

test.each(ROBOTS.map(({ name }, column) => ({ name, column })))(
  '$name is as fast as the table says',
  async ({ column }) => {
    const robot = ROBOTS[column]!;
    const mat = await obey(robot.id, ON_THE_MAT, 1.7, { forward: 1 }, speedOf);
    const bumper = await obey(robot.id, AT_THE_BUMPER, 1.6, { forward: 1 }, speedOf);
    const spin = await obey(robot.id, IN_THE_MIDDLE, 3, { turn: 1 }, turningOf);
    const measured = {
      Mass: `${totalMass(robot).toFixed(1)} kg`,
      'Top speed on the mat': `${mat.steady.toFixed(2)} m/s`,
      'For a moment, down from the bumper': `${bumper.most.toFixed(2)} m/s`,
      'Turning on the spot at full power': `${spin.steady.toFixed(1)} rad/s`,
      'For a moment, early in that turn': `${spin.most.toFixed(1)} rad/s`,
    };
    expect(columnOf('How fast the robots are', column, measured)).toEqual(measured);
  },
);

/** Holds keys for some seconds and lets them go. In metres and degrees. */
async function press(pace: Pace, seconds: number, ...keys: Action[]) {
  const world = await robotAt(ROBOTS[0]!.id, { ...ON_THE_MAT, x: -1.5 });
  const driver = new ArmDriver(ROBOTS[0]!, 'medium', pace);
  const robot = (): RobotState => world.observe().robots[0]!;
  const start = robot().position[0];
  let turned = 0;
  const hold = (time: number, held: readonly Action[]): void => {
    for (let i = 0; i < Math.round(time * world.rate); i++) {
      const before = headingOf(robot().rotation);
      const input = { held: new Set(held), pressed: new Set<Action>() };
      world.step({ blue: driver.update(input, robot(), 1 / world.rate) });
      turned += inDegrees(wrapAngle(headingOf(robot().rotation) - before));
    }
  };
  hold(seconds, keys);
  const end = { x: robot().position[0], turned };
  const speeds = { speed: speedOf(robot()), turning: inDegrees(turningOf(robot())) };
  hold(1.2, []);
  const stop = robot().position[0];
  world.dispose();
  return {
    ...speeds,
    moved: stop - start,
    turned,
    rolled: stop - end.x,
    late: turned - end.turned,
  };
}

test.each(PACES)('at %s pace the keys do what the table says', async (pace) => {
  const millimetres = async (...keys: Action[]) =>
    `${((await press(pace, 0.1, ...keys)).moved * 1000).toFixed(0)} mm`;
  const degrees = async (...keys: Action[]) =>
    `${(await press(pace, 0.1, ...keys)).turned.toFixed(1)} degrees`;
  const drive = await press(pace, 1.6, 'forward');
  const spin = await press(pace, 1.5, 'left');
  const measured = {
    'Tap of 0.1 s, forward': await millimetres('forward'),
    'Tap of 0.1 s, turn': await degrees('left'),
    'Tap of 0.1 s in slow mode, forward': await millimetres('slow', 'forward'),
    'Tap of 0.1 s in slow mode, turn': await degrees('slow', 'left'),
    'Top speed': `${drive.speed.toFixed(2)} m/s`,
    'Way to a stop': `${(drive.rolled * 100).toFixed(0)} cm`,
    'Turning speed': `${spin.turning.toFixed(0)} degrees/s`,
    'Too far in a turn of 90 degrees, letting go 0.2 s late': `${(spin.late + 0.2 * spin.turning).toFixed(0)} degrees`,
  };
  const said = columnOf('How the robot follows the keys', PACES.indexOf(pace), measured);
  expect(said).toEqual(measured);
});

/** Drives over the bumper as if the other robot touched it all the time. */
async function doubtsOnTheWay(robotId: string, pace: Pace, keys: readonly Action[], lastZ: number) {
  const world = await robotAt(robotId, AT_THE_BUMPER);
  const driver = new ArmDriver(getRobot(robotId), 'medium', pace);
  const encounter = noEncounter();
  const doubts: number[] = [];
  for (let i = 0; i < 6 * world.rate; i++) {
    const robot = world.observe().robots[0]!;
    const z = robot.position[2];
    if (z < 0) break;
    const input = { held: new Set(z > lastZ ? keys : []), pressed: new Set<Action>() };
    world.step({ blue: driver.update(input, robot, 1 / world.rate) });
    const state = world.observe();
    encounter.touchedAt = state.time;
    follow(encounter, new StateView(state));
    if (z < lastZ && isIdle(encounter, 'blue')) break;
    const isMoving = speedOf(state.robots[0]!) > PUSHED_SPEED;
    if (isMoving && !drives(encounter, 'blue')) doubts.push(z);
  }
  world.dispose();
  return doubts;
}

test.each(ROBOTS)(
  'the referee knows that $name drives down the bumper by itself',
  async ({ id }) => {
    for (const pace of PACES) {
      for (const keys of [['forward'], ['slow', 'forward']] as const) {
        // The key is held to the end, or until the middle or the front of the robot is at the top.
        for (const lastZ of [-Infinity, BUMPER.centerZ, BUMPER.centerZ + 0.12]) {
          const name = `${pace}, ${keys.join(' ')}, key held until ${lastZ}`;
          expect(await doubtsOnTheWay(id, pace, keys, lastZ), name).toEqual([]);
        }
      }
    }
  },
);
