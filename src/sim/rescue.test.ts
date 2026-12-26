import { expect, test } from 'vitest';
import {
  fromHeading,
  multiply,
  rotate,
  tiltAngle,
  type Transform,
  type Vec2,
  type Vec3,
} from '../shared/math';
import { degrees } from '../spec/units';
import { BUMPER, insideRect, type Team } from '../spec/field';
import { apart, convexHull } from './geometry';
import { bankOf, findRescuePlace, RESCUE_SECONDS, rescueArea, type Bank } from './rescue';
import { Pilot, ROBOT, run, standing, touches } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const NORTH = Math.PI / 2;
const create = (x: number, z: number, heading: number, pieces: PhysicsWorld['setup']['pieces']) =>
  PhysicsWorld.create({
    pieces,
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x, z, heading } }],
  });
const robotOf = (world: PhysicsWorld) => world.observe().robots[0]!;

/** Puts the robot somewhere it could only get to by accident. */
function throwRobot(world: PhysicsWorld, to: Transform): void {
  world['robots'][0]!.body.carry(to, []);
}

function expectStanding(world: PhysicsWorld, team: Team, bank: Bank): void {
  const robot = world.observe().robots.find((candidate) => candidate.team === team)!;
  expect(tiltAngle(robot.rotation)).toBeLessThan(0.02);
  expect(Math.abs(robot.position[1])).toBeLessThan(0.003);
  expect(Math.hypot(...robot.velocity)).toBeLessThan(0.01);
  const area = rescueArea(team, bank);
  for (const [x, z] of robot.footprint) expect(insideRect(area, x, z)).toBe(true);
}

test('takes 5 seconds, counts down, and the robot does not listen meanwhile', async () => {
  const world = await create(-1, 0.8, 0, []);
  run(world, 0.3, IDLE);
  const start = robotOf(world).position;
  expect(robotOf(world).rescueIn).toBeNull();
  world.rescue('blue');
  expect(robotOf(world).rescueIn).toBe(5);
  run(world, 2, { ...IDLE, forward: 1 });
  world.rescue('blue');
  expect(robotOf(world).rescueIn).toBeCloseTo(3, 6);
  run(world, 2.99, { ...IDLE, forward: 1 });
  expect(robotOf(world).rescueIn).toBeGreaterThan(0);
  expect(Math.abs(robotOf(world).position[0] - start[0])).toBeLessThan(0.002);
  run(world, 1 / 60, { ...IDLE, forward: 1 });
  expect(robotOf(world).rescueIn).toBeNull();
  run(world, 0.5, { ...IDLE, forward: 1 });
  expect(robotOf(world).position[0]).toBeGreaterThan(start[0] + 0.2);
  world.dispose();
});

test.each(['cone', 'block'] as const)(
  'on the bumper with a held %s costs nothing',
  async (kind) => {
    const z = BUMPER.centerZ + 0.75;
    const world = await create(-1, z, NORTH, [standing(kind, -1, z - 0.309)]);
    const pilot = new Pilot(world);
    pilot.goTo(kind === 'block' ? 'pickup-block' : 'pickup-cone');
    pilot.setGrip(true);
    pilot.goTo('carry');
    while (pilot.robot.position[2] > BUMPER.centerZ) pilot.step(0.5);
    pilot.wait(0.3);
    expect(bankOf(pilot.robot.footprint)).toBeNull();
    world.rescue('blue');
    pilot.wait(6);
    expectStanding(world, 'blue', 'drivers');
    expect(touches(world, 'piece:0', 'robot:blue:mechanism')).toBe(true);
    expect(touches(world, 'piece:0', 'mat')).toBe(false);
    expect(tiltAngle(world.observe().pieces[0]!.rotation)).toBeLessThan(0.1);
    pilot.drive(1, 0, 1);
    expect(touches(world, 'piece:0', 'mat')).toBe(false);
    world.dispose();
  },
);

test('never puts the robot on the far side of the bumper, wherever it gave up', async () => {
  for (const [from, bank] of [
    [1, 'drivers'],
    [-1, 'containers'],
  ] as const) {
    const world = await create(-1, BUMPER.centerZ + from * 0.6, from * NORTH, []);
    const pilot = new Pilot(world);
    pilot.wait(0.3);
    const before = world.save();
    // Every 6 cm on the way over, up to the moment when the robot has left the bumper behind.
    for (let way = 0.1; way < 1; way += 0.06) {
      world.restore(before);
      const start = pilot.robot.position[2];
      while ((start - pilot.robot.position[2]) * from < way) pilot.step(0.6);
      const crossed = bankOf(pilot.robot.footprint);
      world.rescue('blue');
      // Its motors only brake while it turns, so on the slope it creeps down until the team lifts it.
      pilot.wait(RESCUE_SECONDS - 0.05);
      const stopped = bankOf(pilot.robot.footprint) ?? crossed;
      pilot.wait(0.65);
      expectStanding(world, 'blue', stopped ?? bank);
    }
    world.dispose();
  }
});

test.each([
  ['on its back', [Math.sin(1.4), 0, 0, Math.cos(1.4)]],
  ['on its side', [Math.SQRT1_2, 0, 0, Math.SQRT1_2]],
  ['on its nose', [0, 0, -Math.SQRT1_2, Math.SQRT1_2]],
] as const)('a robot that lies %s stands on its wheels again', async (_, tipped) => {
  const world = await create(-1, 0.9, 0.4, []);
  run(world, 0.2, IDLE);
  throwRobot(world, {
    position: [-1, 0.4, 0.9],
    rotation: multiply(fromHeading(0.4), [...tipped]),
  });
  run(world, 1, IDLE);
  expect(tiltAngle(robotOf(world).rotation)).toBeGreaterThan(0.3);
  world.rescue('blue');
  run(world, 6, IDLE);
  expectStanding(world, 'blue', 'drivers');
  const start = robotOf(world).position;
  run(world, 0.5, { ...IDLE, forward: 1 });
  const { position } = robotOf(world);
  expect(Math.hypot(position[0] - start[0], position[2] - start[2])).toBeGreaterThan(0.2);
  world.dispose();
});

test('puts the robot down clear of loose pieces and of the other robot', async () => {
  const z = 0.8;
  const spots: Vec2[] = [];
  for (let x = -1.45; x < -0.7; x += 0.15) spots.push([x, z], [x, z + 0.2]);
  const world = await PhysicsWorld.create({
    pieces: spots.map(([x, spotZ]) => standing('block', x, spotZ)),
    robots: [
      { team: 'blue', robotId: ROBOT, pose: { x: -1.1, z: BUMPER.centerZ + 0.05, heading: NORTH } },
      { team: 'red', robotId: ROBOT, pose: { x: 1.1, z: BUMPER.centerZ + 0.05, heading: NORTH } },
    ],
  });
  world.rescue('blue');
  world.rescue('red');
  for (let i = 0; i < 6 * 120; i++) world.step({});
  expectStanding(world, 'blue', 'drivers');
  expectStanding(world, 'red', 'drivers');
  const { contacts, pieces } = world.observe();
  expect(JSON.stringify(contacts)).not.toMatch(/piece:\d+","b":"robot/);
  pieces.forEach(({ position }, id) => {
    expect(Math.hypot(position[0] - spots[id]![0], position[2] - spots[id]![1])).toBeLessThan(0.01);
  });
  world.dispose();
});

test('puts the robot down with room to drive off from the robot that blocked it', async () => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'blue', robotId: ROBOT, pose: { x: -1, z: -1.3, heading: -NORTH } },
      { team: 'red', robotId: ROBOT, pose: { x: -1.1, z: -0.8, heading: NORTH } },
    ],
  });
  world.rescue('blue');
  for (let i = 0; i < 6 * 120; i++) world.step({});
  const [blue, red] = world['robots'];
  expectStanding(world, 'blue', 'containers');
  expect(apart(blue!.outline(), red!.outline(), 0.28)).toBe(true);
  world.dispose();
});

test('never puts the robot into a hollow that it cannot drive out of', async () => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'blue', robotId: ROBOT, pose: { x: -1.55, z: 1.6, heading: NORTH } },
      { team: 'red', robotId: ROBOT, pose: { x: -1.38, z: 1.17, heading: 0.42 * Math.PI } },
    ],
  });
  world.rescue('blue');
  for (let i = 0; i < 6 * 120; i++) world.step({});
  expectStanding(world, 'blue', 'drivers');
  const start = robotOf(world).position;
  const others = world.observe().robots[1]!.position;
  let farthest = 0;
  for (const forward of [0.4, -0.4])
    for (let i = 0; i < 1.5 * 120; i++) {
      world.step({ blue: { ...IDLE, forward } });
      const { position } = robotOf(world);
      farthest = Math.max(farthest, Math.hypot(position[0] - start[0], position[2] - start[2]));
    }
  expect(farthest).toBeGreaterThan(0.25);
  const { position } = world.observe().robots[1]!;
  expect(Math.hypot(position[0] - others[0], position[2] - others[2])).toBeLessThan(0.05);
  world.dispose();
});

test('leaves air beside the path on which the robot drives off', () => {
  // From a match: the other robot reaches into the lane with its hand. In the corner behind it, a
  // path with hardly any air was good enough, and nobody could get out of there.
  const other: Vec2[] = [
    [0.967, 1.272],
    [0.989, 0.984],
    [1.125, 0.68],
    [1.209, 0.671],
    [1.303, 0.704],
    [1.382, 1.02],
    [1.351, 1.308],
  ];
  const points = [-0.19, 0.331].flatMap((x) => [-0.198, 0.198].map((z): Vec3 => [x, 0, z]));
  const { position, rotation } = findRescuePlace({
    team: 'red',
    bank: 'drivers',
    now: { position: [1.486, 0, 0.591], rotation: fromHeading(degrees(131)) },
    points,
    pieces: [],
    robots: [other],
  });
  const pathOf = (way: number): Vec2[] =>
    convexHull(
      [0, way].flatMap((ahead) =>
        points.map((point): Vec2 => {
          const [x, , z] = rotate(rotation, [point[0] + ahead, 0, point[2]]);
          return [position[0] + x, position[2] + z];
        }),
      ),
    );
  expect([0.3, -0.3].some((way) => apart(pathOf(way), other, 0.04))).toBe(true);
});

test('in a lane full of pieces it stands on them, but not on the other robot', async () => {
  const pieces = [];
  for (let x = -1.7; x < -0.8; x += 0.11) {
    for (let z = 0.35; z < 1.75; z += 0.11) {
      if (Math.abs(x + 1.1) > 0.28 || Math.abs(z - 0.75) > 0.4) pieces.push([x, z] as Vec2);
    }
  }
  const world = await PhysicsWorld.create({
    pieces: pieces.map(([x, z]) => standing('block', x, z)),
    robots: [
      { team: 'blue', robotId: ROBOT, pose: { x: 0, z: 0.8, heading: NORTH } },
      { team: 'red', robotId: ROBOT, pose: { x: -1.1, z: 0.75, heading: NORTH } },
    ],
  });
  world.rescue('blue');
  for (let i = 0; i < 5 * 120; i++) world.step({});
  const [blue, red] = world['robots'];
  expect(apart(blue!.outline(), red!.outline(), 0.015)).toBe(true);
  for (const [x, z] of blue!.footprint()) {
    expect(insideRect(rescueArea('blue', 'drivers'), x, z)).toBe(true);
  }
  world.dispose();
});

test('from the nursery it goes back to its own lane', async () => {
  const world = await create(-0.2, 0.9, 0, []);
  run(world, 0.2, IDLE);
  world.rescue('blue');
  run(world, 5.5, IDLE);
  expectStanding(world, 'blue', 'drivers');
  world.dispose();
});

test('a team without a robot has nothing to rescue', async () => {
  const world = await create(-1, 0.9, 0, []);
  world.rescue('red');
  run(world, 0.1, IDLE);
  expect(robotOf(world).rescueIn).toBeNull();
  world.dispose();
});
