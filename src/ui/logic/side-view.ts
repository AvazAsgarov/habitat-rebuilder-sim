/**
 * The side view of a robot, worked out from its definition, so that every new robot gets a true
 * drawing for free. The robot looks to the right; millimetres, y down as on paper.
 */
import {
  add,
  fromAxisAngle,
  IDENTITY,
  multiply,
  rotate,
  scale,
  sub,
  type Transform,
  type Vec3,
} from '../../shared/math';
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
  const places = placeParts(robot, pose);
  const outlines = robot.parts.flatMap((part) => {
    const place = places.get(part.id)!;
    return part.colliders.map((collider) => {
      const corners = cornersOf(collider).map((v) =>
        add(place.position, rotate(place.rotation, v)),
      );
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

/** Where each part is when the joints have reached a pose. */
function placeParts(robot: RobotDefinition, pose: PoseName): Map<string, Transform> {
  const { joints: targets, open } = robot.poses[pose];
  const own = (id: string): number =>
    robot.gripper.joints.includes(id) ? open : (targets[id] ?? 0);
  const start = new Map(robot.parts.map((part) => [part.id, part.at]));
  const places = new Map<string, Transform>();

  const placeOf = (id: string): Transform => {
    const known = places.get(id);
    if (known) return known;
    const joint = robot.joints.find((candidate) => candidate.child === id);
    let place: Transform = { position: start.get(id)!, rotation: IDENTITY };
    if (joint) {
      const parent = placeOf(joint.parent);
      const follow = joint.levels ? -own(joint.levels) : 0;
      const value = own(joint.id) + follow;
      const turn = joint.type === 'hinge' ? fromAxisAngle(joint.axis, value) : IDENTITY;
      const slide: Vec3 = joint.type === 'slider' ? scale(joint.axis, value) : [0, 0, 0];
      // Everything is given with the joints at zero: turn about the anchor, then follow the parent.
      const local = add(add(joint.anchor, rotate(turn, sub(start.get(id)!, joint.anchor))), slide);
      place = {
        position: add(
          parent.position,
          rotate(parent.rotation, sub(local, start.get(joint.parent)!)),
        ),
        rotation: multiply(parent.rotation, turn),
      };
    }
    places.set(id, place);
    return place;
  };
  for (const part of robot.parts) placeOf(part.id);
  return places;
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
