/** A robot can drive its hand into the gap between two containers. It may get stuck, but not fly. */
import { afterAll, beforeEach, expect, test } from 'vitest';
import { getRobot } from '../robots';
import { fromHeading } from '../shared/math';
import { IDLE } from '../sim/types';
import { PhysicsWorld } from '../sim/world';
import { degrees } from '../spec/units';
import { ArmDriver } from './index';
import type { Action } from './types';

const robot = getRobot('roller-tube');
/** The robot's own top speed is 1.4 m/s. */
const NOT_THROWN = 1.8;

/** Before the engine began afresh after a false push, both of these threw the robot, at 5.2 and 6 m/s. */
const starts = [
  { x: -0.2818752236655354, heading: degrees(101.4541098175546) },
  { x: -1.1293293360976688, heading: degrees(98.74251704376888) },
];

let world: PhysicsWorld;
let driver: ArmDriver;

beforeEach(async () => {
  world?.dispose();
  world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose: { x: -1.3, z: 0.95, heading: 0 } }],
  });
  driver = new ArmDriver(robot, 'easy', 'full');
});
afterAll(() => world.dispose());

const state = () => world.observe().robots[0]!;

function putBeforeContainers({ x, heading }: (typeof starts)[number]): void {
  for (let i = 0; i < 150; i++) {
    world.step({ blue: { ...IDLE, pose: i === 0 ? 'place-cone' : null } });
  }
  world['robots'][0]!.body.carry({ position: [x, 0, -0.2803], rotation: fromHeading(heading) }, []);
  for (let i = 0; i < 20; i++) world.step({ blue: IDLE });
}

function forward(): void {
  const input = { held: new Set<Action>(['forward']), pressed: new Set<Action>() };
  world.step({ blue: driver.update(input, state(), 1 / world.rate) });
}

test.each(starts)('two containers do not throw a robot, from $x', (start) => {
  putBeforeContainers(start);
  let fastest = 0;
  for (let i = 0; i < 4 * world.rate; i++) {
    forward();
    fastest = Math.max(fastest, Math.hypot(...world['robots'][0]!.body.frame.velocity));
  }
  expect(fastest).toBeLessThan(NOT_THROWN);
  expect(state().position[1]).toBeLessThan(0.05);
});

test('a moment saved right after a false push has the same future', () => {
  putBeforeContainers(starts[0]!);
  for (let i = 0; i < world.rate; i++) forward();
  // Since the bars of the lift have no motors, we know no start that leads to such a push. So the test
  // says that the last step ended with one.
  const contacts = world['contacts'];
  contacts['hasFalsePush'] = true;
  const saved = world.save();
  // Without the driver, whose memory is not part of the world.
  const future = (): string => {
    for (let i = 0; i < 40; i++) world.step({ blue: { ...IDLE, forward: 1 } });
    return JSON.stringify(world.observe());
  };
  const first = future();
  world.restore(saved);
  expect(future()).toBe(first);
  world.restore(saved);
  contacts['hasFalsePush'] = false;
  expect(future(), 'the next step starts afresh').not.toBe(first);
});
