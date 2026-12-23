import { afterEach, beforeEach, expect, test } from 'vitest';
import { getRobot } from '../robots';
import { add, headingOf, length, rotate, sub } from '../shared/math';
import { DRIVE_MOTOR, WHEEL } from '../spec/kit';
import { ROBOT, run } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const TOP_SPEED = DRIVE_MOTOR.freeSpeed * WHEEL.radius;
let world: PhysicsWorld;
const robot = () => world.observe().robots[0]!;
const degrees = (radians: number): number => (radians * 180) / Math.PI;

beforeEach(async () => {
  world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: -1.4, z: 0.9, heading: 0 } }],
  });
  run(world, 0.5, { ...IDLE, pose: 'carry' });
  run(world, 0.7, IDLE);
});
afterEach(() => world.dispose());

test('reaches the top speed that motor and wheels allow, straight ahead', () => {
  run(world, 1.2, { ...IDLE, forward: 1 });
  const { velocity, position } = robot();
  expect(velocity[0]).toBeGreaterThan(TOP_SPEED * 0.95);
  expect(velocity[0]).toBeLessThan(TOP_SPEED * 1.05);
  expect(Math.abs(position[2] - 0.9)).toBeLessThan(0.02);
});

test('backwards at half power it is half as fast', () => {
  run(world, 1, { ...IDLE, forward: 1 });
  run(world, 1, { ...IDLE, forward: -0.5 });
  expect(robot().velocity[0]).toBeCloseTo(-TOP_SPEED / 2, 1);
});

test('turns about its front axle, so that the claw moves little', () => {
  const axle = () => {
    const { position, rotation } = robot();
    return add(position, rotate(rotation, [getRobot(ROBOT).wheels[0]!.at[0], 0, 0]));
  };
  const before = axle();
  const heading = headingOf(robot().rotation);
  run(world, 1, { ...IDLE, turn: 0.2 });
  expect(Math.abs(headingOf(robot().rotation) - heading)).toBeGreaterThan(0.8);
  expect(length(sub(axle(), before))).toBeLessThan(0.02);
});

test('a gentle turn command gives a gentle turn', () => {
  const rates = [0.1, 0.2, 0.4].map((turn) => {
    run(world, 0.8, { ...IDLE, turn });
    return degrees(robot().yawRate);
  });
  expect(rates[0]!).toBeGreaterThan(8);
  expect(rates[0]!).toBeLessThan(30);
  expect(rates[1]! / rates[0]!).toBeGreaterThan(2);
  expect(rates[2]! / rates[1]!).toBeGreaterThan(2);
});

test('at full power it turns almost as fast as its wheels roll, left for a positive turn', () => {
  run(world, 0.7, { ...IDLE, turn: 1 });
  const before = headingOf(robot().rotation);
  let turned = 0;
  for (let i = 0, last = before; i < 10; i++) {
    run(world, 0.1, { ...IDLE, turn: 1 });
    const now = headingOf(robot().rotation);
    turned += (now - last + 4 * Math.PI) % (2 * Math.PI);
    last = now;
  }
  // Each side rolls around the middle of the track; friction in the turn costs a part of it.
  const fastest = degrees(TOP_SPEED / getRobot(ROBOT).wheels[1]!.at[2]);
  expect(degrees(turned)).toBeLessThan(fastest);
  expect(degrees(turned)).toBeGreaterThan(fastest * 0.6);
  expect(robot().yawRate).toBeGreaterThan(0);
  run(world, 1, { ...IDLE, turn: -1 });
  expect(robot().yawRate).toBeLessThan(0);
});

test.each([
  ['with idle keys', IDLE],
  ['without any command', undefined],
])('brakes %s and then stays where it is', (_, command) => {
  run(world, 1, { ...IDLE, forward: 1 });
  const start = robot().position[0];
  run(world, 1.5, command);
  const stopped = robot();
  expect(stopped.position[0] - start).toBeLessThan(0.3);
  run(world, 5, command);
  expect(Math.abs(robot().position[0] - stopped.position[0])).toBeLessThan(0.001);
});

test('takes current to speed up, little at top speed, none while braking', () => {
  run(world, 1 / 120, { ...IDLE, forward: 1 });
  expect(robot().current).toBeGreaterThan(14);
  expect(robot().current).toBeLessThan(18);
  run(world, 1.2, { ...IDLE, forward: 1 });
  expect(robot().current).toBeLessThan(2);
  run(world, 0.05, IDLE);
  expect(robot().current).toBeLessThan(1);
});

test('the footprint is the drivetrain with its wheels', () => {
  const { footprint, position } = robot();
  const { wheels } = getRobot(ROBOT);
  const x = footprint.map((corner) => corner[0] - position[0]);
  const z = footprint.map((corner) => corner[1] - position[2]);
  expect(Math.max(...x)).toBeCloseTo(0.19, 2);
  expect(Math.min(...x)).toBeCloseTo(-0.19, 2);
  const halfWidth = wheels[1]!.at[2] + wheels[1]!.width / 2;
  expect(Math.max(...z)).toBeCloseTo(halfWidth, 2);
  expect(Math.min(...z)).toBeCloseTo(-halfWidth, 2);
});
