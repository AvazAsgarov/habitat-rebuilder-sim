/** How the robot answers the keys in the real physics: this decides whether students can aim. */
import { expect, test } from 'vitest';
import { headingOf } from '../shared/math';
import { createWorld, type World } from '../sim';
import { getRobot } from '../robots';
import { ArmDriver } from './index';
import type { Action } from './types';

const ROBOT = 'class-bot-plus';

/** Holds keys for a while, lets go, and waits until the robot stands still. */
async function tap(milliseconds: number, ...keys: Action[]) {
  const world: World = await createWorld({
    pieces: [],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: 0, z: 0.9, heading: 0 } }],
  });
  const driver = new ArmDriver(getRobot(ROBOT), 'medium');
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
  hold(0.6, []);
  const end = world.observe().robots[0]!;
  world.dispose();
  const degrees = (radians: number) => (radians * 180) / Math.PI;
  return {
    turned: degrees(headingOf(end.rotation) - headingOf(start.rotation)),
    drove: Math.hypot(end.position[0] - start.position[0], end.position[2] - start.position[2]),
    turnRate: degrees(fastest),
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
