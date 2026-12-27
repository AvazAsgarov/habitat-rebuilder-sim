import { describe, expect, test } from 'vitest';
import { BUMPER, FIELD_SIZE } from '../../../src/spec/field';
import { BLOCK, CONE } from '../../../src/spec/pieces';
import type { Vec3 } from '../../../src/shared/math';
import type { Shot } from './camera';
import { hidden, withClearView, type Thing } from './sight';

/** A hand in the middle of the nursery, and a camera half a metre in front of it near the floor. */
const hand: Vec3 = [-0.5, 0.05, 0.9];
const shot = (z = 0.4): Shot => ({ eye: [-0.5, 0.05, hand[2] + z], at: hand, fov: 34 });
const cone = (x: number, z: number): Thing => [x, z, CONE.radius, CONE.height];
/** A cone 20 cm from the hand, so many degrees to the side of the camera. */
const around = (degrees: number): Thing => {
  const angle = (degrees * Math.PI) / 180;
  return cone(hand[0] + 0.2 * Math.sin(angle), hand[2] + 0.2 * Math.cos(angle));
};
const eyes = (things: readonly Thing[]): Vec3 => withClearView([shot()], hand, things)[0]!.eye;

describe('what hides the hand', () => {
  test('a cone right before it does, one beside it or behind it does not', () => {
    expect(hidden(shot(), [cone(-0.5, 1.1)])).toBeGreaterThan(0.1);
    expect(hidden(shot(), [cone(-0.75, 1.1)])).toBe(0);
    expect(hidden(shot(), [cone(-0.5, 0.6)])).toBe(0);
  });

  test('the piece that the hand is about to take is no obstacle', () => {
    expect(hidden(shot(), [cone(hand[0], hand[2])])).toBe(0);
  });

  test('a block does for a camera on the floor, but not for one that looks over it', () => {
    const block: Thing = [-0.5, 1.1, BLOCK.radius, BLOCK.height];
    expect(hidden({ ...shot(), eye: [-0.5, 0.03, 1.3] }, [block])).toBeGreaterThan(0.1);
    expect(hidden({ ...shot(), eye: [-0.5, 0.3, 1.3] }, [block])).toBe(0);
  });

  test('a cone before the lens is worse than one that covers a part', () => {
    expect(hidden(shot(), [cone(-0.45, 1.25)])).toBeGreaterThan(hidden(shot(), [cone(-0.5, 1.1)]));
  });

  test('a camera inside the bumper sees nothing', () => {
    const near: Vec3 = [-0.5, 0.05, BUMPER.centerZ + 0.4];
    expect(hidden({ eye: [-0.5, 0.05, BUMPER.centerZ + 0.05], at: near }, [])).toBeGreaterThan(1);
  });

  test('a camera behind the rail is worse than one behind a cone', () => {
    const outside: Vec3 = [-FIELD_SIZE / 2 - 0.1, 0.05, hand[2]];
    const behindCone = hidden(shot(), [cone(-0.5, 1.1)]);
    expect(hidden({ ...shot(), eye: outside }, [])).toBeGreaterThan(behindCone);
  });
});

describe('a clear view', () => {
  test('the camera stays where it is when nothing is in the way', () => {
    expect(eyes([cone(0.2, 0.9)])).toEqual(shot().eye);
  });

  test('it walks around the hand as little as it needs, at the same distance', () => {
    const things = [cone(-0.5, 1.1), cone(-0.36, 1.12)];
    const eye = eyes(things);
    expect(hidden({ eye, at: hand }, things)).toBe(0);
    expect(Math.hypot(eye[0] - hand[0], eye[2] - hand[2])).toBeCloseTo(0.4);
    // To the side without a cone.
    expect(eye[0]).toBeLessThan(hand[0]);
  });

  test('a little less in the way is not worth a long walk', () => {
    // Before the lens there is a cone on each side, and beside the robot a gap that is hardly wider.
    const eye = eyes([-60, -30, 0, 30, 60].map((degrees) => around(degrees)));
    expect(Math.abs(Math.atan2(eye[0] - hand[0], eye[2] - hand[2]))).toBeLessThan(0.6);
  });

  test('both ends of a move turn by the same angle', () => {
    const [from, to] = withClearView([shot(0.4), shot(0.5)], hand, [cone(-0.5, 1.1)]);
    const angle = ({ eye }: Shot): number => Math.atan2(eye[0] - hand[0], eye[2] - hand[2]);
    expect(angle(from!)).toBeCloseTo(angle(to!));
    expect(angle(from!)).not.toBeCloseTo(0);
  });
});
