import { describe, expect, it } from 'vitest';
import { bumperHeight, bumperSlope, fieldHeight, heldPiece, supportHeight } from './support';
import { fromAxisAngle, IDENTITY, type Quat, type Vec3 } from '../shared/math';
import { BUMPER, BUMPER_PROFILE, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE } from '../spec/field';
import { BLOCK, CONE, type PieceKind } from '../spec/pieces';

const poses = (...pieces: readonly [position: Vec3, rotation?: Quat][]): Float32Array =>
  new Float32Array(pieces.flatMap(([position, rotation = IDENTITY]) => [...position, ...rotation]));

const [spot] = CONTAINER_SPOTS;
const [X, , Z] = spot!.position;
const HIGH = 0.5;

describe('height of the landing ring', () => {
  it('lies on the mat where nothing stands', () => {
    expect(supportHeight(0, 1, HIGH, [], poses())).toBe(0);
    expect(fieldHeight(FIELD_SIZE, 0)).toBe(0);
  });

  it('lies on the floor of a container, and climbs its sloped wall to the rim', () => {
    expect(supportHeight(X, Z, HIGH, [], poses())).toBeCloseTo(CONTAINER.floor);
    const heights = Array.from({ length: 40 }, (_, i) =>
      fieldHeight(X + (CONTAINER.topLength / 2 - 1e-4) * (i / 39), Z),
    );
    heights.forEach((height, i) => {
      if (i > 0) expect(height).toBeGreaterThanOrEqual(heights[i - 1]!);
    });
    expect(heights[39]).toBeCloseTo(CONTAINER.height);
    expect(fieldHeight(X + CONTAINER.topLength / 2 + 0.01, Z)).toBe(0);
  });

  it('follows the profile of the bumper', () => {
    for (const [edge, height] of BUMPER_PROFILE.slice(1, -1)) {
      // The outer edge is a small upright step; a hair inside it the ramp begins.
      expect(bumperHeight(BUMPER.centerZ + edge * (1 - 1e-6))).toBeCloseTo(height, 5);
    }
    expect(bumperHeight(BUMPER.centerZ)).toBe(BUMPER.height);
    expect(bumperSlope(BUMPER.centerZ)).toBe(0);
    const ramp = (BUMPER.flatTop + BUMPER.width) / 4;
    expect(bumperSlope(BUMPER.centerZ + ramp)).toBeLessThan(-0.1);
    expect(bumperSlope(BUMPER.centerZ - ramp)).toBeCloseTo(-bumperSlope(BUMPER.centerZ + ramp));
    expect(bumperHeight(BUMPER.centerZ + BUMPER.width)).toBe(0);
  });

  it('lies on the highest block below the claw', () => {
    const base = CONTAINER.floor;
    const kinds: PieceKind[] = ['block', 'block'];
    const stack = poses(
      [[X, base + BLOCK.height / 2, Z]],
      [[X + 0.004, base + BLOCK.height * 1.5, Z]],
    );
    const top = base + 2 * BLOCK.height;
    expect(supportHeight(X, Z, HIGH, kinds, stack)).toBeCloseTo(top, 5);
    // The upper block is the one in the claw: it does not hide the one below it.
    expect(supportHeight(X, Z, HIGH, kinds, stack, 1)).toBeCloseTo(base + BLOCK.height, 5);
    // The claw is lower than the top of the stack: what counts is what is below it.
    expect(supportHeight(X, Z, base + BLOCK.height + 0.002, kinds, stack)).toBeCloseTo(
      base + BLOCK.height,
      5,
    );
    expect(supportHeight(X + BLOCK.radius + 0.01, Z, HIGH, kinds, stack)).toBeCloseTo(base, 5);
  });

  it('ignores cones and blocks on their side, because nothing can stand on them', () => {
    const kinds: PieceKind[] = ['cone', 'block'];
    const lying = poses(
      [[0, CONE.height / 2, 1]],
      [[0.5, BLOCK.radius, 1], fromAxisAngle([1, 0, 0], Math.PI / 2)],
    );
    expect(supportHeight(0, 1, HIGH, kinds, lying)).toBe(0);
    expect(supportHeight(0.5, 1, HIGH, kinds, lying)).toBe(0);
  });
});

describe('piece in the claw', () => {
  it('is the one around the tool point', () => {
    const kinds: PieceKind[] = ['block', 'cone'];
    const both = poses([[0, 0.1, 1]], [[0.3, 0.2, 1]]);
    expect(heldPiece([0.004, 0.1, 1.003], kinds, both)).toBe(0);
    expect(heldPiece([0.3, 0.16, 1], kinds, both)).toBe(1);
    expect(heldPiece([0, 0.3, 1], kinds, both)).toBe(-1);
    expect(heldPiece([0.05, 0.1, 1], kinds, both)).toBe(-1);
  });
});
