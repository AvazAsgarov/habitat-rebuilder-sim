import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../robots';
import { IDENTITY, rotate, tiltAngle, type Quat, type Vec2 } from '../shared/math';
import { BUMPER, FIELD_SIZE } from '../spec/field';
import { BLOCK, CONE } from '../spec/pieces';
import { lying, Pilot, ROBOT, run, standing, touches } from './testing';
import { IDLE, type PieceStart } from './types';
import { PhysicsWorld } from './world';

const X = -1;
const Z = 0.8;
const { wheels } = getRobot(ROBOT);
const create = (pieces: readonly PieceStart[], robotId = ROBOT) =>
  PhysicsWorld.create({
    pieces,
    robots: [{ team: 'blue', robotId, pose: { x: X, z: Z, heading: 0 } }],
  });

/** Runs and returns the highest speed any piece ever had. */
function fastest(world: PhysicsWorld, seconds: number): number {
  let top = 0;
  for (let i = 0; i < seconds * world.rate; i++) {
    world.step({ blue: IDLE });
    top = Math.max(top, ...world.observe().pieces.map((piece) => piece.speed));
  }
  return top;
}

const starts: Record<string, readonly PieceStart[]> = {
  'under one wheel': [standing('block', X + wheels[0]!.at[0], Z + wheels[0]!.at[2])],
  'under the frame': [standing('block', X, Z)],
  'stacked inside the frame': [standing('block', X, Z), standing('block', X, Z, BLOCK.height)],
  'standing through the frame': [standing('cone', X + 0.05, Z + 0.05)],
  'between the jaws': [standing('cone', X + 0.25, Z)],
  'beside the robot': [standing('block', X, Z + 0.26), standing('cone', X - 0.24, Z)],
  'lying under the frame': [lying('cone', X, Z, 0.031)],
};

const everyStart = ROBOTS.flatMap(({ id, name }) =>
  Object.entries(starts).map(([place, pieces]) => ({ id, name, place, pieces })),
);

test.each(everyStart)('$name starts with a piece $place: no harm', async ({ id, pieces }) => {
  const world = await create(pieces, id);
  expect(fastest(world, 2)).toBeLessThan(0.5);
  expect(tiltAngle(world.observe().robots[0]!.rotation)).toBeLessThan(0.2);
  run(world, 1, { ...IDLE, forward: -1 });
  run(world, 1, { ...IDLE, forward: 1, turn: 0.5 });
  for (const { speed, position } of world.observe().pieces) {
    expect(speed).toBeLessThan(2);
    expect(position[1]).toBeGreaterThan(0);
  }
  expect(world.returned).toBe(0);
  world.dispose();
});

test.each(ROBOTS)('$name does not push a cone at the wall into the mat', async ({ id }) => {
  for (const x of [-0.9, -0.89, -0.88]) {
    const world = await PhysicsWorld.create({
      pieces: [standing('block', x, 1.16), standing('cone', x - 0.24, 0.9)],
      robots: [{ team: 'blue', robotId: id, pose: { x, z: 0.9, heading: 0 } }],
    });
    run(world, 2, IDLE);
    let deepest = 0;
    for (let i = 0; i < world.rate; i++) {
      world.step({ blue: { ...IDLE, forward: -1 } });
      const { position, rotation } = world.observe().pieces[1]!;
      const upright = rotate(rotation, [0, 1, 0])[1];
      const base = (CONE.height / 2) * upright + CONE.radius * Math.sqrt(1 - upright ** 2);
      deepest = Math.max(deepest, base - position[1]);
    }
    expect(deepest).toBeLessThan(0.004);
    world.dispose();
  }
});

test('standing on blocks lifts the robot by their height', async () => {
  const world = await create(wheels.map(({ at }) => standing('block', X + at[0], Z + at[2])));
  const start = { position: [X, BLOCK.height, Z], rotation: [0, 0, 0, 1] } as const;
  world['robots'][0]!.body.carry(start, []);
  run(world, 5, IDLE);
  const { robots, pieces } = world.observe();
  // The foam gives way under its weight, by about half a millimetre under each wheel.
  expect(Math.abs(robots[0]!.position[1] - BLOCK.height)).toBeLessThan(0.003);
  expect(tiltAngle(robots[0]!.rotation)).toBeLessThan(0.01);
  for (const { position } of pieces) {
    expect(Math.abs(position[1] - BLOCK.height / 2)).toBeLessThan(0.001);
  }
  world.dispose();
});

test('driving onto a block with one wheel tilts the robot, and it gets off again', async () => {
  const world = await create([standing('block', X + 0.32, Z + wheels[0]!.at[2])]);
  let tilt = 0;
  for (let i = 0; i < 240; i++) {
    world.step({ blue: { ...IDLE, forward: 0.6 } });
    tilt = Math.max(tilt, tiltAngle(world.observe().robots[0]!.rotation));
  }
  expect(tilt).toBeLessThan(0.3);
  expect(world.observe().robots[0]!.position[0]).toBeGreaterThan(X + 0.4);
  run(world, 1, IDLE);
  expect(world.observe().pieces[0]!.position[1]).toBeGreaterThan(0);
  world.dispose();
});

test('a piece jammed under the frame does not stop the robot', async () => {
  const world = await create([standing('block', X, Z), standing('block', X - 0.03, Z + 0.09)]);
  run(world, 0.5, IDLE);
  run(world, 1.5, { ...IDLE, forward: -0.8 });
  const { position } = world.observe().robots[0]!;
  expect(Math.hypot(position[0] - X, position[2] - Z)).toBeGreaterThan(0.25);
  world.rescue('blue');
  run(world, 6, IDLE);
  expect(tiltAngle(world.observe().robots[0]!.rotation)).toBeLessThan(0.02);
  world.dispose();
});

test('a block squeezed into the claw against a wall comes free', async () => {
  const wall = -FIELD_SIZE / 2;
  const world = await PhysicsWorld.create({
    pieces: [
      standing('block', wall + BLOCK.radius + 0.001, Z),
      standing('block', wall + BLOCK.radius + 0.001, Z, BLOCK.height),
    ],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x: wall + 0.5, z: Z, heading: Math.PI } }],
  });
  const pilot = new Pilot(world);
  pilot.goTo('pickup-block');
  pilot.drive(1.5, 0.6);
  pilot.grip = true;
  pilot.drive(1.5, 1);
  pilot.goTo('carry');
  pilot.setGrip(false);
  const before = pilot.robot.position[0];
  pilot.drive(1, -0.6);
  expect(pilot.robot.position[0]).toBeGreaterThan(before + 0.3);
  expect(world.returned).toBe(0);
  world.dispose();
});

test('a stray piece comes back at the nearest wall as it was, and is counted', async () => {
  const world = await PhysicsWorld.create({
    pieces: [
      standing('cone', -1, 1),
      standing('block', -1.2, 0.4),
      standing('cone', 0.6, 1),
      standing('cone', -0.6, 1),
    ],
    robots: [],
  });
  const half = FIELD_SIZE / 2;
  const FALLEN: Quat = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
  const put = (id: number, [x, z]: Vec2, y: number, rotation = FALLEN): void =>
    world['engine'].place(world['pieces'][id]!, { position: [x, y, z], rotation });
  put(0, [-half - 0.4, 0.9], 0.3);
  // Beside the bumper, where nothing can stand.
  put(1, [-half - 0.2, BUMPER.centerZ], 0.1);
  put(2, [0.6, 1], -0.5);
  put(3, [-0.6, 1], -0.5, IDENTITY);
  run(world, 2);
  expect(world.returned).toBe(4);
  const [side, bumper, below, upright] = world.observe().pieces;
  for (const { position } of world.observe().pieces) {
    expect(Math.abs(position[0])).toBeLessThan(half);
  }
  for (const { rotation } of [bumper!, upright!]) expect(tiltAngle(rotation)).toBeLessThan(0.02);
  // A fallen cone that stood up again on the way would be a present for the player.
  for (const { rotation } of [side!, below!]) expect(tiltAngle(rotation)).toBeGreaterThan(1.5);
  expect(side!.position[0]).toBeLessThan(-half + 0.1);
  expect(Math.abs(side!.position[2] - 0.9)).toBeLessThan(0.05);
  expect(Math.abs(bumper!.position[2] - BUMPER.centerZ)).toBeGreaterThan(BUMPER.width / 2);
  expect(touches(world, 'piece:1', 'mat')).toBe(true);
  expect(Math.hypot(below!.position[0] - 0.6, below!.position[2] - 1)).toBeLessThan(0.05);
  world.dispose();
});

test('something held out over the wall is not taken away', async () => {
  const wall = FIELD_SIZE / 2;
  const world = await PhysicsWorld.create({
    pieces: [standing('cone', X, wall - 0.75)],
    robots: [
      { team: 'blue', robotId: ROBOT, pose: { x: X, z: wall - 1.059, heading: -Math.PI / 2 } },
    ],
  });
  const pilot = new Pilot(world);
  pilot.goTo('pickup-cone');
  pilot.setGrip(true);
  // The highest one.
  pilot.goTo('start');
  pilot.drive(2, 0.4);
  const { position } = world.observe().pieces[0]!;
  expect(position[2]).toBeGreaterThan(wall);
  expect(world.returned).toBe(0);
  expect(touches(world, 'piece:0', 'robot:blue:mechanism')).toBe(true);
  world.dispose();
});
