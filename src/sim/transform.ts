/** Rigid movements: first turn, then shift. */
import { add, conjugate, multiply, rotate, scale, type Transform, type Vec3 } from '../shared/math';

/** Where a point of a moved thing ends up. */
export const apply = (t: Transform, point: Vec3): Vec3 =>
  add(t.position, rotate(t.rotation, point));

/** The movement that does `b` first, then `a`. */
export const compose = (a: Transform, b: Transform): Transform => ({
  position: apply(a, b.position),
  rotation: multiply(a.rotation, b.rotation),
});

export function inverse(t: Transform): Transform {
  const rotation = conjugate(t.rotation);
  return { position: scale(rotate(rotation, t.position), -1), rotation };
}

export const cross = ([ax, ay, az]: Vec3, [bx, by, bz]: Vec3): Vec3 => [
  ay * bz - az * by,
  az * bx - ax * bz,
  ax * by - ay * bx,
];
