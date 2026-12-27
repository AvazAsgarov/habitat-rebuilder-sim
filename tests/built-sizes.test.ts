/**
 * The world of a real match has the sizes in src/spec. This measures the bodies that the engine
 * holds, corner by corner, and not the numbers from which somebody made them.
 */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { Session } from '../src/modes';
import { getRobot, ROBOTS } from '../src/robots';
import type { Vec3 } from '../src/shared/math';
import type { SimBody } from '../src/sim/jolt/body';
import { totalMass } from '../src/sim/jolt/robot';
import { PhysicsWorld } from '../src/sim/world';
import {
  BUMPER,
  CONTAINER,
  CONTAINER_SPOTS,
  CONTAINERS_PER_TEAM,
  FIELD_SIZE,
  NURSERY,
  PLAN,
  rectToWorld,
  TEAMS,
  WALL_HEIGHT,
} from '../src/spec/field';
import { START_CUBE, WHEEL } from '../src/spec/kit';
import { BLOCK, BLOCK_COUNT, CONE, CONE_COUNT, type PieceKind } from '../src/spec/pieces';
import { degrees, inches } from '../src/spec/units';

/** The engine counts with seven digits: a hundredth of a millimetre at the edge of the field. */
const DIGITS = 5;

/** The first moment of a match between two people. */
async function matchOf(robotId: string, rival: string): Promise<PhysicsWorld> {
  let world!: PhysicsWorld;
  const options = { modeId: 'friend-match', team: 'blue', treeValue: 140, seed: 7 } as const;
  const [level, opponent] = ['medium', { robotId: rival, level: 'medium' }] as const;
  await Session.create({ ...options, robotId, level, opponent }, async (setup) => {
    world = await PhysicsWorld.create(setup);
    return world;
  });
  return world;
}

/** The corners of a body: where it is now, or turned back and with its centre of mass at zero. */
function cornersOf(world: PhysicsWorld, { native }: SimBody, isAtZero = false): Vec3[] {
  const { jolt } = world['engine'];
  const { Vec3: Vector, Quat } = jolt;
  const middle = native.GetCenterOfMassPosition();
  const triangles = new jolt.ShapeGetTriangles(
    native.GetShape(),
    new jolt.AABox(new Vector(-9, -9, -9), new Vector(9, 9, 9)),
    isAtZero ? new Vector(0, 0, 0) : new Vector(middle.GetX(), middle.GetY(), middle.GetZ()),
    isAtZero ? new Quat(0, 0, 0, 1) : native.GetRotation(),
    new Vector(1, 1, 1),
  );
  const { buffer } = (jolt as unknown as { HEAPF32: Float32Array }).HEAPF32;
  const [start, bytes] = [triangles.GetVerticesData() as number, triangles.GetVerticesSize()];
  const numbers = [...new Float32Array(buffer, start, bytes / Float32Array.BYTES_PER_ELEMENT)];
  jolt.destroy(triangles);
  return numbers.flatMap((x, i) => (i % 3 === 0 ? [[x, numbers[i + 1]!, numbers[i + 2]!]] : []));
}

/**
 * How far it is from a point to the first surface of a body. Corners alone do not show that a wall is
 * missing, because its neighbours have the same ones.
 */
function wayTo(ref: string, from: Vec3, [x, y, z]: Vec3): number {
  const { jolt } = world['engine'];
  const far = 5;
  const ray = new jolt.RRayCast(new jolt.RVec3(...from), new jolt.Vec3(far * x, far * y, far * z));
  const hit = new jolt.RayCastResult();
  bodyOf(ref).native.GetTransformedShape().CastRay(ray, hit);
  const way = far * hit.mFraction;
  jolt.destroy(ray);
  jolt.destroy(hit);
  return way;
}

const [X, Y, Z] = [0, 1, 2] as const;
type Axis = typeof X | typeof Y | typeof Z;
const highest = (corners: readonly Vec3[], axis: Axis): number =>
  Math.max(...corners.map((corner) => corner[axis]));
const lowest = (corners: readonly Vec3[], axis: Axis): number =>
  Math.min(...corners.map((corner) => corner[axis]));
const sizeOf = (corners: readonly Vec3[], axis: Axis): number =>
  highest(corners, axis) - lowest(corners, axis);
/** The corners at one height. */
const at = (corners: readonly Vec3[], height: number): Vec3[] =>
  corners.filter(([, y]) => Math.abs(y - height) < 1e-4);

const pairs = ROBOTS.map(({ id }, i) => [id, ROBOTS[(i + 1) % ROBOTS.length]!.id] as const);
let world: PhysicsWorld;
beforeAll(async () => {
  world = await matchOf(...pairs[0]!);
});
afterAll(() => world.dispose());

const bodyOf = (ref: string): SimBody => world['engine'].bodies.find((body) => body.ref === ref)!;
const corners = (ref: string): Vec3[] => cornersOf(world, bodyOf(ref));

describe('the field', () => {
  test('the mat is the floor', () => {
    expect(highest(corners('mat'), Y)).toBeCloseTo(0, DIGITS);
  });

  test.each([
    ['right', X, 1],
    ['left', X, -1],
    ['near', Z, 1],
    ['far', Z, -1],
  ] as const)('the %s wall stands at the edge of the playing area', (_, axis, side) => {
    const across = axis === X ? Z : X;
    // Seen from the middle of the field, its inner side is the nearest of all corners out there.
    const outside = corners('perimeter').filter((corner) => side * corner[axis] > FIELD_SIZE / 4);
    const nearest = Math.min(...outside.map((corner) => side * corner[axis]));
    const face = outside.filter((corner) => side * corner[axis] - nearest < 1e-4);
    expect(nearest).toBeCloseTo(FIELD_SIZE / 2, DIGITS);
    expect(highest(face, Y)).toBeCloseTo(WALL_HEIGHT, DIGITS);
    expect(lowest(face, Y)).toBeCloseTo(0, DIGITS);
    expect(sizeOf(face, across)).toBeGreaterThanOrEqual(FIELD_SIZE);
  });

  test('the bumper goes from wall to wall, in the middle of its strip', () => {
    const bumper = corners('bumper');
    expect(sizeOf(bumper, X)).toBeCloseTo(FIELD_SIZE, DIGITS);
    expect(sizeOf(bumper, Y)).toBeCloseTo(BUMPER.height, DIGITS);
    expect(lowest(bumper, Y)).toBeCloseTo(0, DIGITS);
    for (const [height, width] of [
      [0, BUMPER.width],
      [BUMPER.toeHeight, BUMPER.width],
      [BUMPER.height, BUMPER.flatTop],
    ] as const) {
      expect(sizeOf(at(bumper, height), Z)).toBeCloseTo(width, DIGITS);
    }
    const { minZ, maxZ } = rectToWorld(PLAN.bumper);
    expect(lowest(bumper, Z) - minZ).toBeCloseTo(maxZ - highest(bumper, Z), DIGITS);
  });

  test.each(CONTAINER_SPOTS)('container $index of $team', ({ team, index, position }) => {
    const [ref, [x, , z]] = [`container:${team}:${index}`, position];
    expect(sizeOf(corners(`${ref}:wall`), Y)).toBeCloseTo(CONTAINER.height, DIGITS);
    for (const [side, bottom, top] of [
      [[1, 0, 0], CONTAINER.bottomLength, CONTAINER.topLength],
      [[-1, 0, 0], CONTAINER.bottomLength, CONTAINER.topLength],
      [[0, 0, 1], CONTAINER.bottomWidth, CONTAINER.topWidth],
      [[0, 0, -1], CONTAINER.bottomWidth, CONTAINER.topWidth],
    ] as const) {
      // Two looks at the wall, 1 cm from its lower edge and 1 cm from its upper one.
      const [low, high] = [0.01, CONTAINER.height - 0.01];
      const [near, far] = [low, high].map((y) => wayTo(`${ref}:wall`, [x, y, z], side));
      const slope = (far! - near!) / (high - low);
      expect(2 * (near! - 0.01 * slope)).toBeCloseTo(bottom, DIGITS);
      expect(2 * (far! + 0.01 * slope + CONTAINER.wall)).toBeCloseTo(top, DIGITS);
      expect(Math.atan(slope) / degrees(1)).toBeCloseTo(11, 1); // As materials.md says.
    }
    // The rim is at the back wall, with 2 mm of air.
    expect(z - CONTAINER.topWidth / 2 + FIELD_SIZE / 2).toBeCloseTo(0.002, DIGITS);
    const floor = corners(`${ref}:floor`);
    expect(highest(floor, Y)).toBeCloseTo(CONTAINER.floor, DIGITS);
    for (const [axis, middle, size] of [
      [X, x, CONTAINER.bottomLength],
      [Z, z, CONTAINER.bottomWidth],
    ] as const) {
      expect(lowest(floor, axis)).toBeCloseTo(middle - size / 2, DIGITS);
      expect(highest(floor, axis)).toBeCloseTo(middle + size / 2, DIGITS);
    }
  });

  test.each(TEAMS)(
    'the containers of %s have the same room between them and at both ends',
    (team) => {
      const { minX, maxX } = rectToWorld(PLAN[`${team}Planting`]);
      const floors = Array.from({ length: CONTAINERS_PER_TEAM }, (_, index) =>
        corners(`container:${team}:${index}:floor`),
      );
      const from = [minX, ...floors.map((floor) => highest(floor, X))];
      const to = [...floors.map((floor) => lowest(floor, X)), maxX];
      // field.md: (67.5 - 4 x 9.5) / 5 = 5.9 in.
      from.forEach((x, i) => expect(to[i]! - x).toBeCloseTo(inches(5.9), DIGITS));
    },
  );
});

describe('the pieces', () => {
  const SIZES = {
    block: { ...BLOCK, top: BLOCK.radius, middle: BLOCK.height / 2, count: BLOCK_COUNT },
    cone: { ...CONE, top: CONE.tipRadius, middle: CONE.centerOfMass, count: CONE_COUNT },
  } as const;
  const radius = (ring: readonly Vec3[]): number =>
    Math.max(...ring.map(([x, , z]) => Math.hypot(x, z)));

  test.each(['block', 'cone'] as const)('every %s', (kind: PieceKind) => {
    const { count, height, mass, middle, ...size } = SIZES[kind];
    const all = world['pieces'].filter((_, id) => world.setup.pieces[id]!.kind === kind);
    expect(all).toHaveLength(count);
    for (const piece of all) {
      const shape = cornersOf(world, piece, true);
      expect(sizeOf(shape, Y)).toBeCloseTo(height, DIGITS);
      expect(-lowest(shape, Y)).toBeCloseTo(middle, DIGITS);
      expect(radius(at(shape, lowest(shape, Y)))).toBeCloseTo(size.radius, DIGITS);
      expect(radius(at(shape, highest(shape, Y)))).toBeCloseTo(size.top, DIGITS);
      expect(1 / piece.native.GetMotionProperties().GetInverseMass()).toBeCloseTo(mass, 7);
    }
  });

  test('all of them stand on the mat inside the nursery', () => {
    for (const piece of world['pieces']) {
      const shape = cornersOf(world, piece);
      expect(lowest(shape, Y)).toBeCloseTo(0, DIGITS);
      expect(lowest(shape, X)).toBeGreaterThan(NURSERY.minX);
      expect(highest(shape, X)).toBeLessThan(NURSERY.maxX);
      expect(lowest(shape, Z)).toBeGreaterThan(NURSERY.minZ);
      expect(highest(shape, Z)).toBeLessThan(NURSERY.maxZ);
    }
  });
});

test.each(pairs)('%s starts inside the cube of 20 inches and in its plot', async (id, friend) => {
  const match = await matchOf(id, friend);
  const { body, team } = match['robots'][0]!;
  const solids = [...body.bodies, ...body.treads.values()];
  const all = solids.flatMap((part) => cornersOf(match, part));
  for (const axis of [X, Y, Z]) expect(sizeOf(all, axis)).toBeLessThanOrEqual(START_CUBE);
  const plot = rectToWorld(PLAN[`${team}Plot`]);
  expect(lowest(all, X)).toBeGreaterThan(plot.minX);
  expect(highest(all, X)).toBeLessThan(plot.maxX);
  expect(lowest(all, Z)).toBeGreaterThan(plot.minZ);
  expect(highest(all, Z)).toBeLessThan(plot.maxZ);

  const robot = getRobot(id);
  const massOf = ({ native }: SimBody): number => 1 / native.GetMotionProperties().GetInverseMass();
  expect(solids.reduce((sum, part) => sum + massOf(part), 0)).toBeCloseTo(totalMass(robot), 3);
  robot.wheels.forEach(({ type }, i) => {
    // An omni wheel rolls on a body of its own.
    const wheel = cornersOf(match, body.treads.get(i) ?? body.wheels[i]!, true);
    expect(sizeOf(wheel, Y)).toBeCloseTo(2 * WHEEL.radius, 3);
    expect(sizeOf(wheel, Z)).toBeCloseTo(WHEEL[type].width, DIGITS);
  });
  match.dispose();
});
