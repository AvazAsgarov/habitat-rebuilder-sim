/** Finds where the hand will come down: a swinging arm moves it forward or back on its way. */
import { jointPositions, partTransforms } from '../robots/placing';
import type { RobotDefinition } from '../robots/types';
import { clamp, conjugate, rotate, sub, type Transform, type Vec3 } from '../shared/math';
import { apply } from '../shared/transform';
import { STRIDE } from '../sim/frame';
import { pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import type { Aim } from './aim';
import { bumperHeight, bumperSlope, fieldHeight, heldPiece, supportHeight } from './support';

/** Points on the way are this many metres of height apart, at most. */
const STEP = 0.004;
const PATH_STEPS = 40;

/** The tool point in the robot frame, from as high as the arm or lift can go down to the floor. */
export function handPath(robot: RobotDefinition): readonly Vec3[] {
  const { part, toolPoint } = robot.gripper;
  const low = robot.poses['pickup-block'].joints;
  // The first key of the hand raises it. By hand it goes higher than in any ready position.
  const [main] = robot.keys.hand[0]!.joints;
  const { max } = robot.joints.find(({ id }) => id === main)!;
  return Array.from({ length: PATH_STEPS + 1 }, (_, i) => {
    const t = i / PATH_STEPS;
    const joints = jointPositions(robot, { ...low, [main!]: max + (low[main!]! - max) * t });
    return apply(partTransforms(robot, joints).get(part)!, toolPoint);
  });
}

/** The point of the path at this height. */
function atHeight(path: readonly Vec3[], height: number): Vec3 {
  const first = path.findIndex(([, y]) => y <= height);
  const next = first < 0 ? path.length - 1 : Math.max(1, first);
  const [above, below] = [path[next - 1]!, path[next]!];
  const t = clamp((above[1] - height) / (above[1] - below[1]), 0, 1);
  return [above[0] + (below[0] - above[0]) * t, height, above[2] + (below[2] - above[2]) * t];
}

export interface Landing {
  /** The tool point when it has come down. */
  readonly spot: Vec3;
  /** The tool point halfway there. */
  readonly middle: Vec3;
}

/**
 * Follows the hand from where it is now until something stops it.
 * `surface` gives the height that stops it at (x, z), looking down from the height `below`.
 */
export function findLanding(
  path: readonly Vec3[],
  base: Transform,
  tool: Vec3,
  /** How far the piece in the claw reaches down below the tool point. */
  hang: number,
  surface: (x: number, z: number, below: number) => number,
): Landing {
  const start = rotate(conjugate(base.rotation), sub(tool, base.position));
  const lowest = path[path.length - 1]![1];
  const onPath = atHeight(path, start[1]);
  const aside = [start[0] - onPath[0], start[2] - onPath[2]] as const;
  const steps = Math.max(0, Math.ceil((start[1] - lowest) / STEP));
  const way: Vec3[] = [tool];
  for (let i = 1; i <= steps; i++) {
    const [x, y, z] = atHeight(path, start[1] + ((lowest - start[1]) * i) / steps);
    const point = apply(base, [x + aside[0], y, z + aside[1]]);
    const before = way[way.length - 1]!;
    way.push(point);
    if (point[1] - hang <= surface(point[0], point[2], before[1] - hang)) break;
  }
  return { spot: way[way.length - 1]!, middle: way[Math.floor(way.length / 2)]! };
}

/**
 * Radius of an open hand, such as a tube, around its tool point. 0 for a claw, whose hand has
 * nothing that low.
 */
export function mouthRadius({ parts, gripper }: RobotDefinition): number {
  const hand = parts.find(({ id }) => id === gripper.part)!;
  let radius = 0;
  for (const { shape, at, rotation } of hand.colliders) {
    if (shape.type !== 'box') continue;
    const [x, y] = [shape.size[0] / 2, shape.size[1] / 2];
    for (const corner of [
      [x, -y, 0],
      [-x, -y, 0],
    ] as const) {
      const turned = rotation ? rotate(rotation, corner) : corner;
      const [dx, dy, dz] = sub(
        [at[0] + turned[0], at[1] + turned[1], at[2] + turned[2]],
        gripper.toolPoint,
      );
      if (Math.abs(dy) < 0.015) radius = Math.max(radius, Math.hypot(dx, dz));
    }
  }
  return radius;
}

/** What the guide needs to know about a robot. It stays the same during a match. */
export interface Reach {
  readonly path: readonly Vec3[];
  readonly mouth: number;
}

export const reachOf = (robot: RobotDefinition): Reach => ({
  path: handPath(robot),
  mouth: mouthRadius(robot),
});

/** The line and the ring for the hand's place now. */
export function aimOf(
  { path, mouth }: Reach,
  base: Transform,
  tool: Vec3,
  kinds: readonly PieceKind[],
  /** As in a SceneFrame. */
  poses: Float32Array,
): Aim {
  // A tube goes down around a piece, so only the field can stop it, like an empty claw.
  const held = mouth > 0 ? -1 : heldPiece(tool, kinds, poses);
  const kind = held < 0 ? 'block' : kinds[held]!;
  const hang = held < 0 ? 0 : tool[1] - poses[held * STRIDE + 1]! + pieceHeight(kind) / 2;
  const { spot, middle } = findLanding(path, base, tool, hang, (x, z, below) =>
    held < 0 ? fieldHeight(x, z) : supportHeight(x, z, below, kinds, poses, held),
  );
  const [x, , z] = spot;
  const bottom = tool[1] - hang;
  const top = supportHeight(x, z, bottom, kinds, poses, held);
  // A ring around the mouth of a tube lies on the ground around the piece.
  const height = mouth > 0 ? fieldHeight(x, z) : top;
  return {
    from: [tool[0], bottom, tool[2]],
    middle: [middle[0], Math.max(top, middle[1] - hang), middle[2]],
    to: [x, top, z],
    ring: {
      radius: mouth || pieceRadius(kind),
      height,
      slope: height > 0 && height === bumperHeight(z) ? bumperSlope(z) : 0,
    },
  };
}
