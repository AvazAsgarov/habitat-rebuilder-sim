import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { Engine, loadJolt } from './engine';
import { RobotBodies } from './robot';

const STEP = 1 / 120;
const SPEED = 10;

test.each(ROBOTS)('$name: the chain turns both wheels of a side, and only those', async (robot) => {
  for (const driven of robot.wheels.keys()) {
    const engine = new Engine(await loadJolt());
    const bodies = new RobotBodies(engine, robot, 'blue');
    // Nothing is under the robot, so only the chain can move a wheel whose motor does nothing.
    for (let step = 0; step < 30; step++) {
      robot.wheels.forEach((_, i) =>
        bodies.driveWheel(i, { speed: SPEED, limit: i === driven ? 0.1 : 1e-6 }),
      );
      engine.step(STEP);
    }
    robot.wheels.forEach(({ side }, i) => {
      const expected = side === robot.wheels[driven]!.side ? SPEED : 0;
      expect(bodies.wheelSpeed(i)).toBeCloseTo(expected, 1);
    });
    engine.dispose();
  }
});
