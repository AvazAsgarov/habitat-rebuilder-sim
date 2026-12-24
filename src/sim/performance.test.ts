import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { createRandom } from '../shared/random';
import { fillNursery } from './nursery';
import { collect, loadAhead, Pilot } from './testing';
import { IDLE, type RobotCommand } from './types';
import { PhysicsWorld } from './world';

/** Processor time for one simulated second. A busy computer slows even that down: try again. */
const LIMIT = 300;
const AGAIN = { retry: 2 };

/** Runs for some seconds, looked at as often as in the app, and returns the middle cost of one. */
function cost(world: PhysicsWorld, seconds: number, command: (second: number) => RobotCommand) {
  const costs: number[] = [];
  for (let second = 0; second < seconds; second++) {
    const start = process.cpuUsage();
    for (let i = 0; i < world.rate; i++) {
      world.step({ blue: command(second) });
      if (i % 2 === 0) world.frame();
      if (i % 12 === 0) world.observe();
    }
    const { user, system } = process.cpuUsage(start);
    costs.push((user + system) / 1000);
  }
  return costs.sort((a, b) => a - b)[costs.length >> 1]!;
}

test.each(ROBOTS)(
  '$name pushes 36 pieces around: under 300 ms per second',
  AGAIN,
  async ({ id }) => {
    const world = await PhysicsWorld.create({
      pieces: fillNursery(createRandom(2)),
      robots: [{ team: 'blue', robotId: id, pose: { x: -1.1, z: 0.9, heading: 0 } }],
    });
    const push = (second: number) => ({ ...IDLE, forward: second % 2 ? -0.5 : 0.8, turn: 0.3 });
    expect(cost(world, 8, push)).toBeLessThan(LIMIT);
    world.dispose();
  },
);

test.each(ROBOTS)(
  '$name turns with its full load: under 300 ms per second',
  AGAIN,
  async (robot) => {
    const pose = { x: -1, z: 1, heading: 0 };
    const world = await PhysicsWorld.create({
      pieces: loadAhead(robot, pose),
      robots: [{ team: 'blue', robotId: robot.id, pose }],
    });
    collect(new Pilot(world), robot);
    const turn = () => ({ ...IDLE, grip: true, turn: 0.4 });
    expect(cost(world, 5, turn)).toBeLessThan(LIMIT);
    world.dispose();
  },
);
