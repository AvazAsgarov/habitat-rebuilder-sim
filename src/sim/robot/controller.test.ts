/** What the motors are told, without an engine. The tests in the world around it do the rest. */
import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { IDLE, type Breakable } from '../types';
import { chainOf } from './chains';
import { RobotController } from './controller';
import type { MotorOrder } from './motor';

/** Orders for the wheels of a robot that stands still and wants to drive at full power. */
function driveWithout(robot: (typeof ROBOTS)[number], broken: readonly Breakable[]) {
  const orders: MotorOrder[] = [];
  const links = { left: true, right: true };
  const controller = new RobotController(robot, {
    joint: () => ({ position: 0, speed: 0 }),
    wheelSpeed: () => 0,
    driveJoint: () => {},
    driveWheel: (index, order) => (orders[index] = order),
    linkWheels: (side, isLinked) => (links[side] = isLinked),
    pullJoint: () => {},
  });
  controller.step({ ...IDLE, forward: 1 }, 1 / 120, broken);
  const torque = robot.driveMotor.stallTorque;
  const shares = orders.map(({ limit }) => Math.round((100 * limit) / torque) / 100);
  return { shares, links, current: controller.amperes, order: controller.driveOrder };
}

describe.each(ROBOTS)('$name', (robot) => {
  const { wheels } = robot;

  test('the wheels of a side share its motor', () => {
    const { shares, links } = driveWithout(robot, []);
    expect(shares).toEqual(wheels.map(() => 0.5));
    expect(links).toEqual({ left: true, right: true });
  });

  test.each(wheels.map((wheel) => [chainOf(wheel), wheel] as const))(
    'without its %s that wheel rolls freely and the other one gets the whole motor',
    (chain, free) => {
      const whole = driveWithout(robot, []);
      const { shares, links, current, order } = driveWithout(robot, [chain]);
      expect(shares).toEqual(
        wheels.map((wheel) => (wheel === free ? 0 : wheel.side === free.side ? 1 : 0.5)),
      );
      expect(links).toEqual({ left: free.side !== 'left', right: free.side !== 'right' });
      expect(current).toBeCloseTo(whole.current);
      expect(order).toEqual({ forward: 1, turn: 0 });
    },
  );

  test('a motor without chains turns nothing', () => {
    const { shares, order } = driveWithout(robot, ['left-front-chain', 'left-rear-chain']);
    expect(shares).toEqual(wheels.map(({ side }) => (side === 'left' ? 0 : 0.5)));
    expect(order).toEqual({ forward: 0.5, turn: 0.5 });
  });
});
