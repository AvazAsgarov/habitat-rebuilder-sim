import { describe, expect, test } from 'vitest';
import { IDENTITY, type Quat, type Vec3 } from '../../shared/math';
import type { WorldSetup } from '../../sim/types';
import { CONTAINER, CONTAINER_SPOTS, insideHalf } from '../../spec/field';
import { BLOCK, CONE, type PieceKind } from '../../spec/pieces';
import { BINS, blocks, distanceTo, FIELD, solidsOf, type Solid } from './solids';
import { nearest } from './touch';

const LYING: Quat = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
const piece = (kind: PieceKind, position: Vec3, rotation: Quat = IDENTITY): Solid => {
  const setup: WorldSetup = { pieces: [{ kind, position, rotation }], robots: [] };
  const pieces = new Float32Array([...position, ...rotation]);
  return solidsOf(setup, { pieces, robots: [] }).pieces[0]!;
};
const near = (one: Vec3, other: Vec3, within = 0.002): void =>
  one.forEach((value, i) => expect(Math.abs(value - other[i]!)).toBeLessThan(within));

describe('how far a point is from a shape', () => {
  test('a block', () => {
    const block = piece('block', [1, 0.5, 0]);
    expect(distanceTo(block, [1 + BLOCK.radius + 0.1, 0.5, 0])).toBeCloseTo(0.1, 5);
    expect(distanceTo(block, [1, 0.5 + BLOCK.height / 2 + 0.2, 0])).toBeCloseTo(0.2, 5);
    expect(distanceTo(block, [1, 0.5, 0])).toBeCloseTo(-BLOCK.height / 2, 5);
  });

  test('a cone is thin at the top', () => {
    const cone = piece('cone', [0, 0, 0]);
    const top = distanceTo(cone, [0.05, CONE.height / 2 - 0.005, 0]);
    const below = distanceTo(cone, [0.05, -CONE.height / 2 + 0.005, 0]);
    expect(top).toBeGreaterThan(0.03);
    expect(below).toBeCloseTo(0.05 - CONE.radius, 2);
    expect(distanceTo(cone, [0, 0, 0])).toBeLessThan(-0.005);
  });

  test('the walls of a container are hollow', () => {
    const bin = BINS[0]!;
    const [x, , z] = CONTAINER_SPOTS[0]!.position;
    const { z: half } = insideHalf(0.06);
    expect(distanceTo(bin, [x, 0.06, z])).toBeCloseTo(half, 2);
    expect(Math.abs(distanceTo(bin, [x, 0.06, z + half]))).toBeLessThan(1e-4);
    expect(
      distanceTo(bin, [x, CONTAINER.height + 0.1, z + insideHalf(CONTAINER.height).z]),
    ).toBeCloseTo(0.1, 2);
  });
});

describe('where two things touch', () => {
  test('a block at the long wall: its lower rim, because the walls lean outwards', () => {
    const [x, , z] = CONTAINER_SPOTS[2]!.position;
    const top = 0.06;
    const at: Vec3 = [
      x,
      top - BLOCK.height / 2,
      z + insideHalf(top - BLOCK.height).z - BLOCK.radius,
    ];
    const touch = nearest([piece('block', at)], [BINS[2]!])!;
    near(touch.at, [x, top - BLOCK.height, z + insideHalf(top - BLOCK.height).z], 0.012);
    expect(touch.across[2]).toBeLessThan(-0.95);
    expect(Math.abs(touch.gap)).toBeLessThan(0.001);
  });

  test('two blocks side by side: halfway between them, in the middle of their height', () => {
    const a = piece('block', [0, 0.1, 0]);
    const b = piece('block', [2 * BLOCK.radius + 0.0002, 0.1, 0]);
    const touch = nearest([a], [b])!;
    near(touch.at, [BLOCK.radius, 0.1, 0]);
    near(touch.across, [-1, 0, 0], 0.05);
  });

  test('a cone that lies against a tree touches it with its side', () => {
    const block = piece('block', [0, BLOCK.height / 2, 0]);
    const cone = piece('cone', [0, 0.05, 0], LYING);
    const touch = nearest([cone], [block])!;
    expect(touch.at[1]).toBeGreaterThan(BLOCK.height - 0.005);
    expect(touch.across[1]).toBeGreaterThan(0.8);
  });

  test('of several things the nearest one counts', () => {
    const far = piece('block', [0.5, 0, 0]);
    const close = piece('cone', [0, 0, 0.2]);
    const touch = nearest([piece('block', [0, 0, 0])], [far, close])!;
    expect(touch.at[2]).toBeGreaterThan(0.05);
    expect(nearest([far], [])).toBeNull();
  });
});

describe('what stands in the way', () => {
  test('a wall of a container hides what is behind it, and its opening does not', () => {
    const bin = BINS[0]!;
    const [x, , z] = CONTAINER_SPOTS[0]!.position;
    const inside: Vec3 = [x, 0.02, z];
    expect(blocks(bin, inside, [0, 0.1, 0.995], 1)).toBe(true);
    expect(blocks(bin, inside, [0, 1, 0], 1)).toBe(false);
    expect(blocks(bin, inside, [0, 0.9, Math.sqrt(1 - 0.81)], 1)).toBe(false);
  });

  test('only up to the end of the way, and only ahead', () => {
    const block = piece('block', [0.5, 0, 0]);
    expect(blocks(block, [0, 0, 0], [1, 0, 0], 1)).toBe(true);
    expect(blocks(block, [0, 0, 0], [1, 0, 0], 0.4)).toBe(false);
    expect(blocks(block, [0, 0, 0], [-1, 0, 0], 1)).toBe(false);
  });

  test('the rail of the wall round the field hides, and the clear sheet does not', () => {
    const out = [0, 0.27, 1] as const;
    const from: Vec3 = [0, 0.29, 1.6];
    expect(FIELD.some((solid) => blocks(solid, from, [0, 0, 1], 1))).toBe(true);
    expect(FIELD.some((solid) => blocks(solid, [out[0], 0.15, 1.6], [0, 0, 1], 1))).toBe(false);
  });
});
