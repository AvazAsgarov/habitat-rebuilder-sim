import { expect, test } from 'vitest';
import { standing, ROBOT } from './testing';
import { IDLE, type RobotStart } from './types';
import { PhysicsWorld } from './world';

const start = (how: Pick<RobotStart, 'arm' | 'before'> = {}) =>
  PhysicsWorld.create({
    pieces: [standing('block', -1 + 0.312, 0.8)],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1, z: 0.8, heading: 0 }, ...how }],
  });

test('a match can begin with a piece in the claw, and the clock still begins at zero', async () => {
  const world = await start({
    arm: 'pickup-block',
    before: [
      { command: { ...IDLE, grip: true }, seconds: 0.6 },
      { command: { ...IDLE, pose: 'carry', grip: true }, seconds: 2 },
    ],
  });
  const { tick, time, robots, pieces } = world.observe();
  expect([tick, time]).toEqual([0, 0]);
  expect(robots[0]!.gripClosed).toBe(true);
  expect(pieces[0]!.position[1]).toBeGreaterThan(0.19);
  expect(Math.hypot(...robots[0]!.velocity)).toBeLessThan(0.01);
});

test('the arm can start in any ready position, and it stays there', async () => {
  const world = await start({ arm: 'pickup-block' });
  const height = (): number => world.observe().robots[0]!.toolPoint[1];
  const before = height();
  expect(before).toBeLessThan(0.03);
  for (let i = 0; i < world.rate; i++) world.step({ blue: IDLE });
  expect(height()).toBeCloseTo(before, 2);
});

test('without orders for the time before, the hand is open and nothing has moved', async () => {
  const [robot] = (await start()).observe().robots;
  expect(robot!.gripClosed).toBe(false);
  expect(robot!.position[0]).toBeCloseTo(-1, 6);
});
