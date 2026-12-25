import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import type { RobotDefinition } from '../robots/types';
import { headingOf, sub, wrapAngle } from '../shared/math';
import { DRIVE_ROTOR, WHEEL } from '../spec/kit';
import { collect, loadAhead, Pilot } from './testing';
import { PhysicsWorld } from './world';

const START = { x: -1, z: 1, heading: 0 };

/** One drives both wheels of a side. */
const MOTORS = 2;

/**
 * A shorted motor brakes in proportion to its speed, so a robot rolls on for speed times this time:
 * its mass times its free speed, divided by the push of its motors at a standstill. The rotors of the
 * motors turn along, and behind the gears they count like more mass.
 */
function rollOut({ parts, wheels, driveMotor }: RobotDefinition, speed: number): number {
  const rotors = (MOTORS * DRIVE_ROTOR) / WHEEL.radius ** 2;
  const mass = [...parts, ...wheels].reduce((sum, part) => sum + part.mass, rotors);
  const { freeSpeed, stallTorque } = driveMotor;
  return (speed * mass * freeSpeed * WHEEL.radius ** 2) / (MOTORS * stallTorque);
}

test.each(ROBOTS)('at 0:00 $name stops, stands still and keeps its load', async (robot) => {
  const world = await PhysicsWorld.create({
    pieces: loadAhead(robot, START),
    robots: [{ team: 'blue', robotId: robot.id, pose: START }],
  });
  const pilot = new Pilot(world);
  collect(pilot, robot);
  // The time runs out while it drives back in a curve.
  pilot.drive(1, -0.6, 0.2);
  world.switchOff();
  const { position: end, velocity } = pilot.robot;
  // The driver does not want to believe it.
  pilot.grip = false;
  pilot.goTo('pickup-block', 0.5);
  pilot.drive(0.5, 1, 1);
  const stopped = pilot.robot;
  const longest = 1.1 * rollOut(robot, Math.hypot(...velocity));
  expect(Math.hypot(...sub(stopped.position, end))).toBeLessThan(longest);
  pilot.drive(5, 1, 1);
  const { position, rotation, toolPoint } = pilot.robot;
  expect(Math.hypot(...sub(position, stopped.position))).toBeLessThan(0.003);
  expect(Math.abs(wrapAngle(headingOf(rotation) - headingOf(stopped.rotation)))).toBeLessThan(0.01);
  expect(Math.abs(toolPoint[1] - stopped.toolPoint[1])).toBeLessThan(0.004);
  for (const piece of world.observe().pieces) {
    expect(piece.position[1], 'still in the claw').toBeGreaterThan(toolPoint[1] - 0.02);
    expect(piece.speed).toBeLessThan(0.005);
  }
  world.dispose();
});
