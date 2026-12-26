/** Robots seen from above, arm included, and how close they are to each other. */
import type { Vec2 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { convexHull } from '../../sim/geometry';
import type { Stand } from '../autopilot/player';
import type { Shape } from '../autopilot/shape';
import { liesDown, shadowOf } from './lying';

export type Outline = readonly Vec2[];

/** The keys of a bot never bring it closer to the other robot than this, in metres. */
export const CLOSEST = 0.04;
/** The claw with its fingers and its load reaches this far around the point between its pads. */
export const HAND = 0.075;

/** Everything that another robot could run into. */
export function outlineOf(robot: RobotState): Outline {
  if (liesDown(robot)) return shadowOf(robot);
  const {
    footprint,
    toolPoint: [x, , z],
  } = robot;
  return convexHull([
    ...footprint,
    [x - HAND, z - HAND],
    [x + HAND, z - HAND],
    [x + HAND, z + HAND],
    [x - HAND, z + HAND],
  ]);
}

/** The corners of a robot with its hand raised: metres ahead of its axle, and to its right. */
export type Corners = readonly Vec2[];

export function cornersOf({ body: { front, back, side }, reach }: Shape): Corners {
  const tip = Math.max(front, reach('carry') + HAND);
  const hand: Vec2[] =
    tip > front
      ? [
          [tip, -HAND],
          [tip, HAND],
        ]
      : [];
  return [[back, side], [back, -side], [front, -side], ...hand, [front, side]];
}

/** Everything that it covers on a straight way, negative for backwards. */
export const swept = (corners: Corners, way: number): Corners =>
  corners.map(([ahead, right]): Vec2 => [ahead > 0 === way > 0 ? ahead + way : ahead, right]);

export function placed(corners: Corners, { x, z, heading }: Stand): Outline {
  const [fx, fz] = [Math.cos(heading), -Math.sin(heading)];
  return corners.map(([ahead, right]) => [
    x + ahead * fx - right * fz,
    z + ahead * fz + right * fx,
  ]);
}

export const moved = (outline: Outline, [x, z]: Vec2): Outline =>
  outline.map(([px, pz]): Vec2 => [px + x, pz + z]);

/** Turned to the left by an angle about a point on the floor. */
export function turned(outline: Outline, [cx, cz]: Vec2, angle: number): Outline {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return outline.map(([x, z]): Vec2 => {
    const [dx, dz] = [x - cx, z - cz];
    return [cx + dx * cos + dz * sin, cz + dz * cos - dx * sin];
  });
}

/** Up to this share of a drive may lead towards a robot that stands beside this one. */
const ALONG = 0.35;

/** A drive, negative for backwards, would push the other robot and not just pass it. */
export function leadsInto([x, z]: Vec2, heading: number, way: number, other: Outline): boolean {
  const middle = (i: 0 | 1) => other.reduce((sum, point) => sum + point[i], 0) / other.length;
  const [dx, dz] = [middle(0) - x, middle(1) - z];
  const towards = (dx * Math.cos(heading) - dz * Math.sin(heading)) * Math.sign(way);
  return towards > ALONG * Math.hypot(dx, dz);
}

/** Metres between two outlines without dents, 0 when they overlap. */
export const gapBetween = (a: Outline, b: Outline): number =>
  overlap(a, b) ? 0 : Math.sqrt(Math.min(nearest(a, b), nearest(b, a)));

function overlap(a: Outline, b: Outline): boolean {
  return !hasSideBetween(a, b) && !hasSideBetween(b, a);
}

/** One side of `a` has all of `b` in front of it. */
function hasSideBetween(a: Outline, b: Outline): boolean {
  for (let i = 0; i < a.length; i++) {
    const [x, z] = a[i]!;
    const [nx, nz] = a[(i + 1) % a.length]!;
    let isBetween = true;
    for (const [px, pz] of b) {
      if ((px - x) * (nz - z) - (pz - z) * (nx - x) > 0) continue;
      isBetween = false;
      break;
    }
    if (isBetween) return true;
  }
  return false;
}

/** Smallest squared distance from a corner of `a` to a side of `b`. */
function nearest(a: Outline, b: Outline): number {
  let least = Infinity;
  for (let i = 0; i < b.length; i++) {
    const [x, z] = b[i]!;
    const [nx, nz] = b[(i + 1) % b.length]!;
    const [sx, sz] = [nx - x, nz - z];
    const long = sx * sx + sz * sz;
    for (const [px, pz] of a) {
      const along = long === 0 ? 0 : ((px - x) * sx + (pz - z) * sz) / long;
      const share = along < 0 ? 0 : along > 1 ? 1 : along;
      const [dx, dz] = [px - x - share * sx, pz - z - share * sz];
      least = Math.min(least, dx * dx + dz * dz);
    }
  }
  return least;
}
