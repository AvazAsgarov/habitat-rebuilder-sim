/**
 * The side view of a robot, worked out from its definition, so that every new robot gets a true
 * drawing for free. The robot looks to the right; millimetres, y down as on paper.
 */
import { add, IDENTITY, rotate, scale, type Vec3 } from '../../shared/math';
import { apply } from '../../shared/transform';
import { partTransforms, posePositions } from '../../robots/placing';
import type { Collider, PoseName, RobotDefinition } from '../../robots/types';

export type Point = readonly [x: number, y: number];

export interface Outline {
  readonly role: 'drivetrain' | 'mechanism';
  readonly points: readonly Point[];
}

export interface SideView {
  /** From far to near, so that drawing in this order is right. */
  readonly outlines: readonly Outline[];
  readonly wheels: readonly { readonly x: number; readonly y: number; readonly radius: number }[];
}

const paper = (v: Vec3): Point => [v[0] * 1000, -v[1] * 1000];

export function sideView(robot: RobotDefinition, pose: PoseName): SideView {
  const places = partTransforms(robot, posePositions(robot, pose));
  const outlines = robot.parts.flatMap((part) => {
    const place = places.get(part.id)!;
    return part.colliders.map((collider) => {
      const corners = cornersOf(collider).map((v) => apply(place, v));
      return {
        role: part.role,
        points: hull(corners.map(paper)),
        depth: Math.max(...corners.map((v) => v[2])),
      };
    });
  });
  return {
    outlines: outlines
      .sort((a, b) => a.depth - b.depth)
      .map(({ role, points }) => ({ role, points })),
    wheels: robot.wheels
      .filter((wheel) => wheel.side === 'right')
      .map(({ at, radius }) => ({ x: at[0] * 1000, y: -at[1] * 1000, radius: radius * 1000 })),
  };
}

/** Points on the surface of a collider, in the frame of its part. */
function cornersOf(collider: Collider): Vec3[] {
  const { shape, at, rotation = IDENTITY } = collider;
  const local: Vec3[] = [];
  if (shape.type === 'box') {
    const [x, y, z] = scale(shape.size, 0.5);
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) for (const k of [-1, 1]) local.push([i * x, j * y, k * z]);
    }
  } else {
    for (let step = 0; step < 24; step++) {
      const angle = (step / 24) * 2 * Math.PI;
      const [x, z] = [Math.cos(angle) * shape.radius, Math.sin(angle) * shape.radius];
      local.push([x, shape.length / 2, z], [x, -shape.length / 2, z]);
    }
  }
  return local.map((v) => add(at, rotate(rotation, v)));
}

/** Convex hull (monotone chain). */
function hull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Point[]): Point[] => {
    const chain: Point[] = [];
    for (const point of list) {
      while (chain.length > 1 && !turnsLeft(chain.at(-2)!, chain.at(-1)!, point)) chain.pop();
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

const turnsLeft = (a: Point, b: Point, c: Point): boolean =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-9;
