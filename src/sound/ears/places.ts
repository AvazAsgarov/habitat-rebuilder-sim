/** Reads turns and distances out of the positions of a picture, without making garbage. */
import type { Vec3 } from '../../shared/math';

/** Numbers per body, as in a SceneFrame: x y z and the quaternion x y z w. */
export const STRIDE = 7;

/**
 * Angle in radians by which body `b` is turned about `axis` of body `a`, between minus and plus one
 * half turn.
 */
export function turnOf(values: Float32Array, a: number, b: number, axis: Vec3): number {
  const [i, j] = [a * STRIDE + 3, b * STRIDE + 3];
  const [ax, ay, az, aw] = [values[i]!, values[i + 1]!, values[i + 2]!, values[i + 3]!];
  const [bx, by, bz, bw] = [values[j]!, values[j + 1]!, values[j + 2]!, values[j + 3]!];
  const x = aw * bx - ax * bw - ay * bz + az * by;
  const y = aw * by + ax * bz - ay * bw - az * bx;
  const z = aw * bz - ax * by + ay * bx - az * bw;
  const w = aw * bw + ax * bx + ay * by + az * bz;
  return wrapped(2 * Math.atan2(x * axis[0] + y * axis[1] + z * axis[2], w));
}

/** How far body `b` stands from body `a` along `axis` of `a`, in metres. */
export function wayOf(values: Float32Array, a: number, b: number, axis: Vec3): number {
  const [i, j] = [a * STRIDE, b * STRIDE];
  const [x, y, z] = directionOf(values, a, axis);
  return (
    (values[j]! - values[i]!) * x +
    (values[j + 1]! - values[i + 1]!) * y +
    (values[j + 2]! - values[i + 2]!) * z
  );
}

/** Where `axis` of a body points in the world. */
export function directionOf(values: Float32Array, body: number, axis: Vec3): Vec3 {
  const at = body * STRIDE + 3;
  const [x, y, z, w] = [values[at]!, values[at + 1]!, values[at + 2]!, values[at + 3]!];
  const tx = 2 * (y * axis[2] - z * axis[1]);
  const ty = 2 * (z * axis[0] - x * axis[2]);
  const tz = 2 * (x * axis[1] - y * axis[0]);
  return [
    axis[0] + w * tx + y * tz - z * ty,
    axis[1] + w * ty + z * tx - x * tz,
    axis[2] + w * tz + x * ty - y * tx,
  ];
}

/** An angle as the shortest way round. */
export const wrapped = (angle: number): number =>
  angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));
