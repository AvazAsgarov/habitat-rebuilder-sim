/**
 * A camera pose seen as a place on a ball round the point it looks at. That is how a hand holds a
 * camera: it walks round something, comes nearer or climbs higher.
 */
import { clamp, wrapAngle, type Vec3 } from '../shared/math';
import type { CameraPose } from './cameras';

export interface Orbit {
  /** The point in the middle of the picture. */
  readonly target: Vec3;
  readonly distance: number;
  /** Direction from the target to the camera, seen from above: 0 is towards the drivers. */
  readonly azimuth: number;
  /** Angle above the horizon. */
  readonly elevation: number;
}

export function orbitOf({ position, target, up }: Pick<CameraPose, 'position' | 'target' | 'up'>) {
  const [x, y, z] = [position[0] - target[0], position[1] - target[1], position[2] - target[2]];
  const flat = Math.hypot(x, z);
  const distance = Math.hypot(flat, y);
  // Straight above, only the upper edge of the picture tells where the camera came from.
  const azimuth = flat > 1e-4 * distance ? Math.atan2(x, z) : Math.atan2(-up[0], -up[2]);
  return { target, distance, azimuth, elevation: Math.atan2(y, flat) } satisfies Orbit;
}

/** Position and upper edge of the camera. The horizon is always level. */
export function placeOn({ target, distance, azimuth, elevation }: Orbit) {
  const [sinA, cosA] = [Math.sin(azimuth), Math.cos(azimuth)];
  const [sinE, cosE] = [Math.sin(elevation), Math.cos(elevation)];
  return {
    position: [
      target[0] + sinA * cosE * distance,
      target[1] + sinE * distance,
      target[2] + cosA * cosE * distance,
    ],
    up: [-sinA * sinE, cosE, -cosA * sinE],
  } satisfies Partial<CameraPose>;
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** A pose on the way from one to the other, along an arc and never through what they look at. */
export function between(from: CameraPose, to: CameraPose, t: number): CameraPose {
  const [a, b] = [orbitOf(from), orbitOf(to)];
  // Even steps for the eye: from 4 m to 2 m looks like as much as from 1 m to 0.5 m.
  const distance = a.distance * (b.distance / a.distance) ** t;
  // While the camera comes nearer, what it is going to look at must not leave the picture.
  const isNearer = Math.abs(Math.log(b.distance / a.distance)) > 0.01;
  const s = isNearer ? (distance - a.distance) / (b.distance - a.distance) : t;
  const target: CameraPose['target'] = [
    mix(a.target[0], b.target[0], s),
    mix(a.target[1], b.target[1], s),
    mix(a.target[2], b.target[2], s),
  ];
  const place = placeOn({
    target,
    distance,
    azimuth: a.azimuth + wrapAngle(b.azimuth - a.azimuth) * t,
    elevation: mix(a.elevation, b.elevation, t),
  });
  return {
    ...place,
    target,
    fov: mix(from.fov, to.fov, t),
    shift: [mix(from.shift[0], to.shift[0], t), mix(from.shift[1], to.shift[1], t)],
  };
}

/** Seconds that a calm camera takes for the way: a short one for a small change. */
export function secondsBetween(from: CameraPose, to: CameraPose): number {
  const [a, b] = [orbitOf(from), orbitOf(to)];
  const turn = Math.abs(wrapAngle(b.azimuth - a.azimuth)) + Math.abs(b.elevation - a.elevation);
  const nearer = Math.abs(Math.log(b.distance / a.distance));
  const aside = Math.hypot(...a.target.map((value, i) => b.target[i]! - value));
  return clamp(0.45 + 0.18 * turn + 0.12 * nearer + 0.12 * aside, 0.5, 1.2);
}

/** Starts and ends without a jerk. */
export const easeInOut = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);
