import { expect, test } from 'vitest';
import { tiltAngle, type Vec3 } from '../shared/math';
import { frictionBetween } from '../spec/materials';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE } from '../spec/field';
import { BLOCK, CONE } from '../spec/pieces';
import { GRAVITY } from '../spec/units';
import { run, standing, touches } from './testing';
import { PhysicsWorld } from './world';

const HALF = FIELD_SIZE / 2;
const create = (pieces: PhysicsWorld['setup']['pieces']) =>
  PhysicsWorld.create({ pieces, robots: [] });

/** Gives a piece a push that no command could give. */
function push(world: PhysicsWorld, id: number, velocity: Vec3): void {
  const body = world['pieces'][id]!;
  body.native.SetLinearVelocity(world['engine'].vector(velocity));
  body.readSpeeds();
}

test('a piece 1 mm from a wall does not touch it, one at the wall does', async () => {
  const gap = 0.001;
  const world = await create([
    standing('block', -HALF + BLOCK.radius + gap, 0.5),
    standing('cone', -HALF + CONE.radius + gap, 0.8),
    standing('block', -HALF + BLOCK.radius, 1.1),
  ]);
  for (const seconds of [1 / 120, 1]) {
    run(world, seconds);
    expect(touches(world, 'piece:0', 'mat')).toBe(true);
    expect(touches(world, 'piece:0', 'perimeter')).toBe(false);
    expect(touches(world, 'piece:1', 'perimeter')).toBe(false);
    expect(touches(world, 'piece:2', 'perimeter')).toBe(true);
  }
  world.dispose();
});

test('blocks side by side touch only without a gap', async () => {
  const world = await create([
    standing('block', -1, 0.8),
    standing('block', -1 + 2 * BLOCK.radius + 0.001, 0.8),
    standing('block', -1 - 2 * BLOCK.radius + 0.0001, 0.8),
  ]);
  run(world, 1);
  expect(touches(world, 'piece:0', 'piece:1')).toBe(false);
  expect(touches(world, 'piece:0', 'piece:2')).toBe(true);
  world.dispose();
});

test('a cone that leans on a container wall touches wall and floor in every single step', async () => {
  const [x, , z] = CONTAINER_SPOTS[2]!.position;
  const lean = 0.9;
  const world = await create([
    {
      kind: 'cone',
      position: [x + 0.05, CONTAINER.floor + 0.09, z],
      rotation: [0, 0, -Math.sin(lean / 2), Math.cos(lean / 2)],
    },
    standing('block', x - 0.06, z, CONTAINER.floor),
  ]);
  run(world, 2);
  for (let i = 0; i < 60; i++) {
    run(world, 1 / 120);
    const { speed, rotation } = world.observe().pieces[0]!;
    expect(speed).toBeLessThan(0.005);
    expect(tiltAngle(rotation)).toBeGreaterThan(0.5);
    expect(touches(world, 'piece:0', 'container:blue:2:wall')).toBe(true);
    expect(touches(world, 'piece:0', 'container:blue:2:floor')).toBe(true);
    expect(touches(world, 'piece:0', 'mat')).toBe(false);
    expect(touches(world, 'piece:1', 'container:blue:2:wall')).toBe(false);
    expect(touches(world, 'piece:1', 'container:blue:2:floor')).toBe(true);
  }
  world.dispose();
});

test('every pair is named once', async () => {
  const world = await create([standing('block', -1, 0.8), standing('cone', -1, 0.8, BLOCK.height)]);
  run(world, 0.5);
  expect(world.observe().contacts).toEqual([
    { a: 'mat', b: 'piece:0' },
    { a: 'piece:0', b: 'piece:1' },
  ]);
  world.dispose();
});

test('each surface slows a sliding block with its own friction, the lid less than the mat', async () => {
  const world = await create([
    standing('block', -1.4, 0.8),
    standing('block', -1.4, BUMPER.centerZ, BUMPER.height),
  ]);
  run(world, 0.3);
  const speed = 0.6;
  for (const id of [0, 1]) push(world, id, [speed, 0, 0]);
  const start = world.observe().pieces.map((piece) => piece.position[0]);
  run(world, 1);
  (['mat', 'lid'] as const).forEach((surface, id) => {
    const way = world.observe().pieces[id]!.position[0] - start[id]!;
    const expected = speed ** 2 / (2 * GRAVITY * frictionBetween('foam', surface).sliding);
    expect(way / expected).toBeGreaterThan(0.9);
    expect(way / expected).toBeLessThan(1.1);
  });
  world.dispose();
});

test('a block that rolls on its edge comes to rest', async () => {
  const edge: PhysicsWorld['setup']['pieces'][number] = {
    kind: 'block',
    position: [-1.4, BLOCK.radius, 0.8],
    rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
  };
  const world = await create([edge]);
  run(world, 0.2);
  push(world, 0, [0.4, 0, 0]);
  run(world, 0.5);
  expect(world.observe().pieces[0]!.speed).toBeGreaterThan(0.1);
  run(world, 1.5);
  expect(world.observe().pieces[0]!.speed).toBeLessThan(0.001);
  world.dispose();
});
