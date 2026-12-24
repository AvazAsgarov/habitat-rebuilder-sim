/** Foam weighs next to nothing, and one robot cannot push the other harder than itself. */
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../robots';
import { tiltAngle } from '../shared/math';
import { BLOCK } from '../spec/pieces';
import { ROBOT, run, standing } from './testing';
import { IDLE, type PieceStart, type WorldSetup } from './types';
import { PhysicsWorld } from './world';

const Z = 0.9;
/** Free speed of the motors on their wheels, m/s. */
const TOP_SPEED = 1.49;
const { wheels } = getRobot(ROBOT);

const start = async (
  pieces: readonly PieceStart[],
  robots: WorldSetup['robots'],
  pose: 'carry' | 'pickup-cone' = 'carry',
): Promise<PhysicsWorld> => {
  const world = await PhysicsWorld.create({ pieces, robots });
  run(world, 1, { ...IDLE, pose });
  return world;
};

const blueAt = (x: number, robotId = ROBOT) =>
  ({ team: 'blue', robotId, pose: { x, z: Z, heading: 0 } }) as const;

/** Momentum of a whole robot along x, kg m/s. */
const momentum = (world: PhysicsWorld, robot: number): number => {
  const { bodies, treads } = world['robots'][robot]!.body;
  return [...bodies, ...treads.values()].reduce(
    (sum, { native, velocity }) =>
      sum + velocity[0] / native.GetMotionProperties().GetInverseMass(),
    0,
  );
};

test.each(ROBOTS)(
  '$name gives the other robot only the push that it loses itself',
  async (robot) => {
    const red = {
      team: 'red',
      robotId: ROBOT,
      pose: { x: 0.1, z: Z, heading: Math.PI / 2 },
    } as const;
    const world = await start([], [blueAt(-1.2, robot.id), red], 'pickup-cone');
    let before = 0;
    // Claw first, at full speed, into a robot that stands across its way.
    while (Math.abs(momentum(world, 1)) < 0.1) {
      before = momentum(world, 0);
      world.step({ blue: { ...IDLE, forward: 1 } });
      expect(world.observe().time).toBeLessThan(3);
    }
    expect(before).toBeGreaterThan(5);
    for (let i = 0; i < 24; i++) {
      world.step({ blue: { ...IDLE, forward: 1 } });
      // The wheels add a little while the crash lasts: 40 N for 0.2 s at most.
      expect(momentum(world, 0) + momentum(world, 1)).toBeLessThan(before + (40 * (i + 2)) / 120);
    }
    expect(momentum(world, 0)).toBeLessThan(before * 0.8);
    world.dispose();
  },
);

test('twelve standing cones do not slow a robot down', async () => {
  const rows = [0, 1, 2, 3].flatMap((row) =>
    [-1, 0, 1].map((column) => standing('cone', -0.35 + row * 0.08, Z + column * 0.08)),
  );
  const world = await start(rows, [blueAt(-1.4)]);
  run(world, 1.6, { ...IDLE, forward: 1 });
  const { position, velocity } = world.observe().robots[0]!;
  expect(position[0]).toBeGreaterThan(0.4);
  expect(velocity[0]).toBeGreaterThan(TOP_SPEED * 0.9);
  world.dispose();
});

test('pushing a cone takes no more than the friction under it', async () => {
  const speeds: number[] = [];
  for (const pieces of [[], [standing('cone', -0.95, Z)]]) {
    const world = await start(pieces, [blueAt(-1.35)]);
    run(world, 2.5, { ...IDLE, forward: 0.2 });
    if (pieces.length > 0) expect(world.observe().pieces[0]!.speed).toBeGreaterThan(0.1);
    speeds.push(world.observe().robots[0]!.velocity[0]);
    world.dispose();
  }
  expect(speeds[1]!).toBeGreaterThan(speeds[0]! * 0.98);
});

test('a wheel that pushes against a block climbs it, and shoves it along when it is only slow', async () => {
  const ahead = wheels[0]!.at[0] + 0.0795;
  for (const [forward, climbs] of [
    [1, true],
    [0.3, false],
  ] as const) {
    const world = await start([standing('block', -1 + ahead, Z + wheels[0]!.at[2])], [blueAt(-1)]);
    let tilt = 0;
    for (let i = 0; i < world.rate; i++) {
      world.step({ blue: { ...IDLE, forward } });
      tilt = Math.max(tilt, tiltAngle(world.observe().robots[0]!.rotation));
      expect(world.observe().pieces[0]!.position[1]).toBeGreaterThan(BLOCK.height / 2 - 0.004);
    }
    // One wheel up on 25 mm of foam, over a track of 370 mm.
    expect(tilt > 0.05).toBe(climbs);
    if (!climbs) expect(world.observe().robots[0]!.velocity[0]).toBeGreaterThan(0.4);
    world.dispose();
  }
});

test('a claw in a heap does not soften the block under a wheel', async () => {
  const [wheel] = wheels;
  const from = [-0.8 + wheel!.at[0], Z + wheel!.at[2]] as const;
  const to = [-0.42, Z] as const;
  const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (2 * BLOCK.radius));
  const direction = Math.atan2(to[1] - from[1], to[0] - from[0]);
  // A row of touching blocks from under the wheel to the claw.
  const row = Array.from({ length: steps + 1 }, (_, i) => {
    const way = i * 2 * BLOCK.radius;
    return standing(
      'block',
      from[0] + way * Math.cos(direction),
      from[1] + way * Math.sin(direction),
    );
  });
  const world = await PhysicsWorld.create({ pieces: row, robots: [blueAt(-0.8)] });
  const lifted = { position: [-0.8, BLOCK.height + 0.001, Z], rotation: [0, 0, 0, 1] } as const;
  world['robots'][0]!.body.carry(lifted, []);
  for (let i = 0; i < 3 * world.rate; i++) {
    world.step({ blue: { ...IDLE, pose: i === 0 ? 'pickup-block' : null } });
    expect(world.observe().pieces[0]!.position[1]).toBeGreaterThan(BLOCK.height / 2 - 0.001);
  }
  world.dispose();
});
