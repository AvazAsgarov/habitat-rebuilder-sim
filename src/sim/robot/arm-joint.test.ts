import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import type { Joint, RobotDefinition } from '../../robots/types';
import { ArmJoint, type Reading } from './arm-joint';

const DT = 1 / 120;
const STILL: Reading = { position: 0, speed: 0 };
const robot = getRobot('tree-lifter');
const lift = robot.joints.find(({ id }) => id === 'lift')!;
const { drive } = lift;
if (drive.type !== 'motor' || !drive.push) throw new Error('The lift needs a push limit.');
const { motor, push } = drive;

/** The torque a motor gives with an order at a standstill, with its direction. */
const torque = (arm: ArmJoint, now: Reading): number => {
  const { order } = arm.control(now, STILL, DT);
  return Math.sign(order.speed - now.speed) * order.limit;
};
const create = (joint: Joint = lift, of: RobotDefinition = robot): ArmJoint =>
  new ArmJoint(of, joint, 0, { lift: 0 });

test('a lift that is held up presses down with no more than its push limit', () => {
  const arm = create();
  arm.goTo(lift.min);
  let strongest = 0;
  for (let i = 0; i < 240; i++) {
    arm.advance(0, DT);
    strongest = Math.min(strongest, torque(arm, STILL));
  }
  expect(strongest).toBeCloseTo(-push, 3);
});

test('without that limit it would press with all its strength', () => {
  const arm = create({ ...lift, drive: { type: 'motor', motor } });
  arm.goTo(lift.min);
  let strongest = 0;
  for (let i = 0; i < 240; i++) {
    arm.advance(0, DT);
    strongest = Math.min(strongest, torque(arm, STILL));
  }
  expect(strongest).toBeCloseTo(-motor.stallTorque, 3);
});

test('upwards the lift keeps its full strength, also right after pressing', () => {
  const arm = create();
  arm.goTo(lift.min);
  for (let i = 0; i < 240; i++) {
    arm.advance(0, DT);
    arm.control(STILL, STILL, DT);
  }
  arm.goTo(lift.max);
  let strongest = 0;
  for (let i = 0; i < 60; i++) {
    arm.advance(0, DT);
    strongest = Math.max(strongest, torque(arm, STILL));
  }
  expect(strongest).toBeCloseTo(motor.stallTorque, 3);
});

test('a joint that follows another one moves its target along, within its own limits', () => {
  const level = robot.joints.find(({ id }) => id === 'level')!;
  const arm = create(level);
  expect(arm.target(-0.4)).toBeCloseTo(-0.4, 9);
  expect(arm.target(-9)).toBe(level.min);
  // The other joint went ahead: this one is pulled after it.
  const { order } = arm.control(STILL, { position: -0.1, speed: 0 }, DT);
  expect(order.speed).toBeLessThan(0);
});
