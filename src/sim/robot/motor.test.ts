import { expect, test } from 'vitest';
import { ARM_MOTOR, DRIVE_MOTOR } from '../../spec/kit';
import { batteryCurrent, loopPower, motorOrder, tune } from './motor';

test('torque falls in a straight line from stall to free speed', () => {
  const { freeSpeed, stallTorque } = DRIVE_MOTOR;
  expect(motorOrder(DRIVE_MOTOR, 1, 0).limit).toBeCloseTo(stallTorque, 4);
  expect(motorOrder(DRIVE_MOTOR, 1, freeSpeed / 2).limit).toBeCloseTo(stallTorque / 2, 4);
  expect(motorOrder(DRIVE_MOTOR, 1, freeSpeed).limit).toBeCloseTo(0, 4);
});

test('without power it brakes harder the faster it turns', () => {
  const order = motorOrder(DRIVE_MOTOR, 0, DRIVE_MOTOR.freeSpeed / 4);
  expect(order.speed).toBe(0);
  expect(order.limit).toBeCloseTo(DRIVE_MOTOR.stallTorque / 4, 4);
});

test('the battery gives the stall current at a standstill and nothing while braking', () => {
  expect(batteryCurrent(DRIVE_MOTOR, 1, 0)).toBeCloseTo(8.5, 6);
  expect(batteryCurrent(DRIVE_MOTOR, 1, DRIVE_MOTOR.freeSpeed)).toBeCloseTo(0, 6);
  expect(batteryCurrent(DRIVE_MOTOR, 0, DRIVE_MOTOR.freeSpeed)).toBe(0);
  expect(batteryCurrent(DRIVE_MOTOR, -1, 0)).toBeCloseTo(8.5, 6);
});

test('the loop holds an arm under load at its target without swinging past it', () => {
  const dt = 1 / 120;
  const inertia = 0.05;
  const load = -1.8;
  const gains = tune(ARM_MOTOR, inertia, 25);
  const state = { sum: 0 };
  const arm = { position: 0, speed: 0 };
  let highest = 0;
  for (let i = 0; i < 240; i++) {
    const power = loopPower(state, gains, ARM_MOTOR, { position: 0.5, speed: 0 }, arm, dt);
    const torque = ARM_MOTOR.stallTorque * (power - arm.speed / ARM_MOTOR.freeSpeed);
    arm.speed += ((torque + load) / inertia) * dt;
    arm.position += arm.speed * dt;
    highest = Math.max(highest, arm.position);
  }
  expect(arm.position).toBeCloseTo(0.5, 3);
  expect(highest).toBeLessThan(0.56);
});
