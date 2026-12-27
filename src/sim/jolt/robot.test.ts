import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import type { RobotDefinition } from '../../robots/types';
import { DRIVE_MOTOR } from '../../spec/kit';
import { motorOrder } from '../robot/motor';
import { IDLE } from '../types';
import { PhysicsWorld } from '../world';
import { Engine, loadJolt } from './engine';
import { RobotBodies } from './robot';

const STEP = 1 / 120;

/** Wheel speeds step by step while nothing is under the robot. */
async function inTheAir(
  robot: RobotDefinition,
  power: (wheel: number, step: number) => number | null,
  steps: number,
  isLinked: (step: number) => boolean = () => true,
): Promise<number[][]> {
  const engine = new Engine(await loadJolt());
  const bodies = new RobotBodies(engine, robot, 'blue');
  const speeds: number[][] = [];
  for (let step = 0; step < steps; step++) {
    bodies.linkWheels('left', isLinked(step));
    robot.wheels.forEach((_, i) => {
      const now = power(i, step);
      const { speed, limit } = motorOrder(DRIVE_MOTOR, now ?? 0, bodies.wheelSpeed(i));
      bodies.driveWheel(i, { speed, limit: now === null ? 1e-6 : limit / 2 });
    });
    engine.step(STEP);
    speeds.push(robot.wheels.map((_, i) => bodies.wheelSpeed(i)));
  }
  engine.dispose();
  return speeds;
}

test.each(ROBOTS)('$name: the chain turns both wheels of a side, and only those', async (robot) => {
  for (const driven of robot.wheels.keys()) {
    // Only the chain can move a wheel whose motor does nothing.
    const speeds = await inTheAir(robot, (wheel) => (wheel === driven ? 0.5 : null), 60);
    robot.wheels.forEach(({ side }, i) => {
      const expected = side === robot.wheels[driven]!.side ? DRIVE_MOTOR.freeSpeed / 2 : 0;
      expect(speeds.at(-1)![i]).toBeCloseTo(expected, 0);
    });
  }
});

test.each(ROBOTS)('$name: a free wheel follows the power of its motor', async (robot) => {
  const powers = [1, 1, -0.4, 0, 0.7];
  const speeds = await inTheAir(robot, (_, step) => powers[Math.floor(step / 60)]!, 300);
  powers.forEach((power, i) => {
    for (const speed of speeds[i * 60 + 59]!) {
      expect(Math.abs(speed - power * DRIVE_MOTOR.freeSpeed)).toBeLessThan(0.1);
    }
  });
});

test.each(ROBOTS)('$name: its wheels turn evenly while they slip', async (robot) => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose: { x: -1, z: 0.8, heading: 0 } }],
  });
  const { body } = world['robots'][0]!;
  let [last, jumps] = [0, 0];
  for (let step = 0; step < 360; step++) {
    world.step({ blue: { ...IDLE, turn: 1 } });
    const speed = body.wheelSpeed(0);
    if (step >= 240) jumps += Math.abs(speed - last);
    last = speed;
  }
  world.dispose();
  expect(jumps / 120).toBeLessThan(0.5);
});

test('without its link each wheel of a side turns on its own, until it is linked again', async () => {
  const [robot] = ROBOTS;
  const [driven, other] = robot!.wheels.flatMap(({ side }, i) => (side === 'left' ? [i] : []));
  const speeds = await inTheAir(
    robot!,
    (wheel) => (wheel === driven ? 0.5 : null),
    120,
    (step) => step >= 60,
  );
  const speed = DRIVE_MOTOR.freeSpeed / 2;
  expect(speeds[59]![driven!]).toBeCloseTo(speed, 0);
  // The robot hangs in the air and swings back a little, so the loose wheel seems to turn slowly.
  expect(Math.abs(speeds[59]![other!]!)).toBeLessThan(speed / 50);
  for (const wheel of [driven!, other!]) expect(speeds[119]![wheel]).toBeCloseTo(speed, 0);
});

test.each(ROBOTS)(
  '$name: whatever goes wrong in the engine, nothing throws it away',
  async (robot) => {
    const world = await PhysicsWorld.create({
      pieces: [],
      robots: [{ team: 'blue', robotId: robot.id, pose: { x: 0, z: 0.8, heading: 0 } }],
    });
    const engine = world['engine'];
    const { frame, bodies } = world['robots'][0]!.body;
    const [x] = frame.position;
    frame.native.SetLinearVelocity(new engine.jolt.Vec3(500, 0, 0));
    world.step({ blue: IDLE });
    for (const { velocity } of bodies) expect(Math.hypot(...velocity)).toBeLessThan(5.01);
    expect(Math.abs(frame.position[0] - x)).toBeLessThan(0.05);
    world.dispose();
  },
);
