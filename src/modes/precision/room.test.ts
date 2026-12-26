import { afterEach, describe, expect, test } from 'vitest';
import { fromAxisAngle, IDENTITY, type Quat, type Vec3 } from '../../shared/math';
import { createRandom } from '../../shared/random';
import { run, standing } from '../../sim/testing';
import type { PieceStart } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { CONTAINER, CONTAINER_SPOTS, insideHalf } from '../../spec/field';
import { BLOCK, CONE, pieceHeight, type PieceKind } from '../../spec/pieces';
import { degrees } from '../../spec/units';
import { roomToPiece, roomToWalls, tightest, type Room, type Side } from './room';

const CONTAINER_1 = 1;
const [X, , Z] = CONTAINER_SPOTS[CONTAINER_1]!.position;

/** A piece beside the middle of the container, its base at a height above the mat. */
const at = (
  kind: PieceKind,
  x: number,
  z: number,
  base: number = CONTAINER.floor,
  rotation: Quat = IDENTITY,
): PieceStart => ({
  kind,
  position: [X + x, base + pieceHeight(kind) / 2, Z + z],
  rotation,
});

const to = (rooms: readonly Room[], side: Side): Room => rooms.find((room) => room.to === side)!;

describe('worked out by hand', () => {
  const SLOPE = (insideHalf(CONTAINER.height).x - insideHalf(0).x) / CONTAINER.height;
  /** The shortest way to a leaning wall is shorter than the way along the floor. */
  const SHORTER = Math.cos(Math.atan(SLOPE));

  test('a piece on the floor is as far from a wall as a ruler on the floor would say', () => {
    const { x, z } = insideHalf(CONTAINER.floor);
    for (const [kind, radius] of [
      ['block', BLOCK.radius],
      ['cone', CONE.radius],
    ] as const) {
      const rooms = roomToWalls(at(kind, 0.05, -0.01), CONTAINER_1);
      expect(to(rooms, 'left').mm).toBeCloseTo(1000 * (x + 0.05 - radius), 2);
      expect(to(rooms, 'right').mm).toBeCloseTo(1000 * (x - 0.05 - radius), 2);
      expect(to(rooms, 'front').mm).toBeCloseTo(1000 * (z + 0.01 - radius), 2);
      expect(to(rooms, 'back').mm).toBeCloseTo(1000 * (z - 0.01 - radius), 2);
      expect(tightest(rooms)?.to).toBe('back');
    }
  });

  test('the ruler starts on the piece and ends on the wall', () => {
    const { start, end } = to(roomToWalls(at('block', 0.05, 0), CONTAINER_1), 'right');
    const base = [expect.closeTo(CONTAINER.floor, 5), expect.closeTo(Z, 4)];
    expect(start).toEqual([expect.closeTo(X + 0.05 + BLOCK.radius, 5), ...base]);
    expect(end).toEqual([expect.closeTo(X + insideHalf(CONTAINER.floor).x, 5), ...base]);
  });

  test('a higher piece has more room, measured straight to the leaning wall', () => {
    const base = CONTAINER.floor + BLOCK.height;
    const { mm, start, end } = to(roomToWalls(at('block', 0.05, 0, base), CONTAINER_1), 'right');
    expect(mm).toBeCloseTo(1000 * (insideHalf(base).x - 0.05 - BLOCK.radius) * SHORTER, 2);
    expect(start[1]).toBeCloseTo(base, 5);
    expect(end[1]).toBeLessThan(base);
    expect(end[0]).toBeCloseTo(X + insideHalf(end[1]).x, 5);
  });

  test('a lying cone reaches as far as its length', () => {
    // On its side with the base to the right: the edge of the base is level with the axis.
    const lying = at('cone', 0, 0, 0, fromAxisAngle([0, 0, 1], Math.PI / 2));
    const level: PieceStart = { ...lying, position: [X, 0.06, Z] };
    const { mm, start } = to(roomToWalls(level, CONTAINER_1), 'right');
    const lowEdge = 0.06 - CONE.radius;
    expect(start[0]).toBeCloseTo(X + CONE.height / 2, 5);
    expect(start[1]).toBeCloseTo(lowEdge, 5);
    expect(mm).toBeCloseTo(1000 * (insideHalf(lowEdge).x - CONE.height / 2) * SHORTER, 2);
  });

  test('above the rim there is no wall any more, only the rim', () => {
    // A block that hangs over the rim, half of it outside.
    const above = at('block', insideHalf(CONTAINER.height).x, 0, CONTAINER.height + 0.02);
    const { mm, end } = to(roomToWalls(above, CONTAINER_1), 'right');
    expect(mm).toBeCloseTo(20, 2);
    expect(end[1]).toBeCloseTo(CONTAINER.height, 5);
  });

  test('two upright trees are as far apart as their blocks', () => {
    const room = roomToPiece(at('block', -0.055, 0), at('block', 0.055, 0));
    expect(room.mm).toBeCloseTo(1000 * (0.11 - 2 * BLOCK.radius), 2);
    expect(room.to).toBe('tree');
    expect(roomToPiece(at('block', 0, 0), at('block', 0.07, 0)).mm).toBe(0);
  });
});

describe('the engine and the ruler agree', () => {
  let world: PhysicsWorld | null = null;
  afterEach(() => {
    world?.dispose();
    world = null;
  });

  /**
   * The engine reports a touch when two surfaces come closer than 0.2 mm, and it rounds every edge
   * with a radius of 1 mm. A sharp edge would reach 0.42 mm farther than such a round one.
   */
  const TOUCH_MM = 0.2 + 0.42;

  test('pieces that lie touch exactly the walls to which there is no room', async () => {
    const random = createRandom(5);
    const between = (from: number, till: number): number => from + random() * (till - from);
    let [touching, free] = [0, 0];
    for (let round = 0; round < 6; round++) {
      // One throw into each container.
      const pieces = CONTAINER_SPOTS.map(({ position }, i): PieceStart => {
        const axis: Vec3 = [between(-1, 1), between(-1, 1), between(-1, 1)];
        const size = Math.hypot(...axis);
        return {
          kind: i % 2 === 0 ? 'cone' : 'block',
          position: [position[0] + between(-0.06, 0.06), 0.2, position[2] + between(-0.02, 0.02)],
          rotation: fromAxisAngle(
            [axis[0] / size, axis[1] / size, axis[2] / size],
            between(0, 2 * Math.PI),
          ),
        };
      });
      world = await PhysicsWorld.create({ pieces, robots: [] });
      run(world, 3);
      const state = world.observe();
      for (const [container, piece] of state.pieces.entries()) {
        const { team, index, position } = CONTAINER_SPOTS[container]!;
        // One that jumped out again proves nothing.
        if (Math.abs(piece.position[0] - position[0]) > 0.12 || piece.speed > 0.005) continue;
        const wall = `container:${team}:${index}:wall`;
        const isTouching = state.contacts.some(({ a, b }) =>
          [a, b].every((name) => name === wall || name === `piece:${piece.id}`),
        );
        const { mm } = tightest(roomToWalls(piece, container))!;
        if (isTouching) expect(mm).toBeLessThan(TOUCH_MM);
        else expect(mm).toBeGreaterThan(0);
        if (isTouching) touching += 1;
        else free += 1;
      }
      world.dispose();
      world = null;
    }
    expect(touching).toBeGreaterThan(10);
    expect(free).toBeGreaterThan(5);
  });

  test('a block pushed closer and closer to the wall touches where the room ends', async () => {
    const edge = insideHalf(CONTAINER.floor).x - BLOCK.radius;
    for (const [mm, isTouching] of [
      [0, true],
      [0.5, false],
    ] as const) {
      const piece = standing('block', X + edge - mm / 1000, Z, CONTAINER.floor);
      world = await PhysicsWorld.create({ pieces: [piece], robots: [] });
      run(world, 0.5);
      const { contacts, pieces } = world.observe();
      expect(contacts.some(({ a, b }) => [a, b].includes('container:blue:1:wall'))).toBe(
        isTouching,
      );
      const measured = tightest(roomToWalls(pieces[0]!, CONTAINER_1))!.mm;
      expect(measured).toBeCloseTo(isTouching ? 0 : mm, 0);
      world.dispose();
      world = null;
    }
  });

  test('a leaning cone: the engine and the ruler find the same side', async () => {
    // Farther from the wall it slides down and lies flat.
    const leaning = at('cone', 0.07, 0, 0, fromAxisAngle([0, 0, 1], degrees(-65)));
    world = await PhysicsWorld.create({ pieces: [leaning], robots: [] });
    run(world, 2);
    const { pieces, contacts } = world.observe();
    const nearest = tightest(roomToWalls(pieces[0]!, CONTAINER_1))!;
    expect(contacts.some(({ a, b }) => [a, b].includes('container:blue:1:wall'))).toBe(true);
    expect(nearest.to).toBe('right');
    expect(nearest.mm).toBeLessThan(TOUCH_MM);
  });
});
