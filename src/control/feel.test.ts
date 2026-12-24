/** How the robot answers the keys in the real physics: this decides whether students can aim. */
import { describe, expect, test } from 'vitest';
import { headingOf } from '../shared/math';
import { createWorld, type World } from '../sim';
import type { RobotState } from '../sim/types';
import { getRobot } from '../robots';
import { ArmDriver } from './index';
import type { Action, Pace } from './types';

const ROBOT = 'class-bot-plus';

const inDegrees = (radians: number): number => (radians * 180) / Math.PI;

/** Holds keys for a while, lets go, and waits until the robot stands still. */
const tap = (milliseconds: number, ...keys: Action[]) => tapAt('full', milliseconds, ...keys);

async function tapAt(pace: Pace, milliseconds: number, ...keys: Action[]) {
  const world: World = await createWorld({
    pieces: [],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1.5, z: 0.9, heading: 0 } }],
  });
  const driver = new ArmDriver(getRobot(ROBOT), 'medium', pace);
  const hold = (seconds: number, held: Action[]) => {
    let fastest = 0;
    for (let i = 0; i < Math.round(seconds * world.rate); i++) {
      const input = { held: new Set(held), pressed: new Set<Action>() };
      const robot = world.observe().robots[0]!;
      world.step({ blue: driver.update(input, robot, 1 / world.rate) });
      fastest = Math.max(fastest, Math.abs(robot.yawRate));
    }
    return fastest;
  };
  hold(0.5, []);
  const start = world.observe().robots[0]!;
  const fastest = hold(milliseconds / 1000, keys);
  const released = world.observe().robots[0]!;
  hold(0.6, []);
  const end = world.observe().robots[0]!;
  world.dispose();
  const turned = (to: RobotState) => inDegrees(headingOf(to.rotation) - headingOf(start.rotation));
  const drove = ({ position: [x, , z] }: RobotState) =>
    Math.hypot(x - start.position[0], z - start.position[2]);
  return {
    turned: turned(end),
    turnedBefore: turned(released),
    drove: drove(end),
    droveBefore: drove(released),
    turnRate: inDegrees(fastest),
  };
}

test('held, the turn key turns the robot at 120 to 260 degrees per second', async () => {
  const { turnRate } = await tap(700, 'left');
  expect(turnRate).toBeGreaterThan(120);
  expect(turnRate).toBeLessThan(260);
});

test('a quick slow tap aims: it does something, but only a few degrees', async () => {
  const quick = await tap(120, 'slow', 'left');
  expect(quick.turned).toBeGreaterThan(0.3);
  expect(quick.turned).toBeLessThan(4);
  const longer = await tap(300, 'slow', 'left');
  expect(longer.turned).toBeGreaterThan(quick.turned * 1.5);
  expect(longer.turned).toBeLessThan(15);
});

test('a quick slow tap forward moves the claw a few millimetres', async () => {
  const { drove } = await tap(120, 'slow', 'forward');
  expect(drove).toBeGreaterThan(0.001);
  expect(drove).toBeLessThan(0.03);
});

describe.each(['calm', 'normal'] as const)('at %s pace', (pace) => {
  test('a short tap moves the robot a little: 1 to 2 cm or 3 to 5 degrees', async () => {
    const { drove } = await tapAt(pace, 100, 'forward');
    expect(drove).toBeGreaterThan(0.01);
    expect(drove).toBeLessThan(0.02);
    const { turned } = await tapAt(pace, 100, 'left');
    expect(turned).toBeGreaterThan(3);
    expect(turned).toBeLessThan(5);
  });

  test('the turn ends with the key', async () => {
    const { turned, turnedBefore } = await tapAt(pace, 600, 'left');
    expect(turned - turnedBefore).toBeLessThan(6);
    // Braking must not swing the robot back either.
    expect(turned - turnedBefore).toBeGreaterThan(0);
  });
});

test('at calm pace a player who lets go 0.2 s late turns less than 20 degrees too far', async () => {
  const { turnRate, turned, turnedBefore } = await tapAt('calm', 900, 'left');
  expect(turnRate * 0.2 + turned - turnedBefore).toBeLessThan(20);
});

test('at normal pace crossing the field takes at most a tenth longer than at full pace', async () => {
  const [full, normal] = [
    await tapAt('full', 1900, 'forward'),
    await tapAt('normal', 2090, 'forward'),
  ];
  expect(normal.droveBefore).toBeGreaterThan(full.droveBefore);
});
