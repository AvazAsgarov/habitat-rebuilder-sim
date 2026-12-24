/** Small vector helpers shared by every layer. World axes: x right, y up, z towards the drivers. */

export type Vec2 = readonly [x: number, z: number];
export type Vec3 = readonly [x: number, y: number, z: number];
/** Quaternion as x, y, z, w. */
export type Quat = readonly [x: number, y: number, z: number, w: number];

export interface Transform {
  readonly position: Vec3;
  readonly rotation: Quat;
}

export const IDENTITY: Quat = [0, 0, 0, 1];

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a: Vec3): number => Math.sqrt(dot(a, a));
/** The same direction with length 1. */
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / length(a));

/** Rotates a vector by a quaternion. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + y * tz - z * ty,
    v[1] + w * ty + z * tx - x * tz,
    v[2] + w * tz + x * ty - y * tx,
  ];
}

/** The rotation that applies `b` first, then `a`. */
export function multiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export const conjugate = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];

export function fromAxisAngle(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}

/** Angle in radians between a body's own up axis and the world's up axis. */
export const tiltAngle = (q: Quat): number => Math.acos(clamp(rotate(q, [0, 1, 0])[1], -1, 1));

/**
 * Heading of a robot in radians. Zero looks along +x (to the right as the drivers see it), a
 * quarter turn looks at the containers (-z). Positive is counter-clockwise seen from above.
 */
export function headingOf(q: Quat): number {
  const forward = rotate(q, [1, 0, 0]);
  return Math.atan2(-forward[2], forward[0]);
}

export const fromHeading = (heading: number): Quat => fromAxisAngle([0, 1, 0], heading);

/** Wraps an angle to -pi..pi. */
export function wrapAngle(angle: number): number {
  const turn = 2 * Math.PI;
  return angle - turn * Math.round(angle / turn);
}
