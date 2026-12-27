/** What the claws of Class Bot Plus and Tree Lifter have in common: soft pads and how they grip. */
import { fromAxisAngle, type Vec3 } from '../shared/math';
import { CONTAINER } from '../spec/field';
import { BLOCK } from '../spec/pieces';
import { degrees } from '../spec/units';
import type { Collider, Pose, PoseName, PoweredJoint } from './types';

export const SIDES = ['left', 'right'] as const;
export type Side = (typeof SIDES)[number];
/** The way out of the claw on this side, along z. */
export const outOf = (side: Side): 1 | -1 => (side === 'left' ? -1 : 1);

const PAD_ANGLE = degrees(15);
/** Two soft strips in a shallow V, so that round pieces stay in the middle. */
export const vee = (
  side: Side,
  { from, to }: { readonly from: number; readonly to: number },
  inward = 0,
): Collider[] =>
  [1, -1].map((end) => ({
    shape: { type: 'box', size: [0.0207, to - from, 0.005] },
    at: [end * 0.0106, (from + to) / 2, outOf(side) * (-0.0003 - inward)],
    rotation: fromAxisAngle([0, 1, 0], end * outOf(side) * PAD_ANGLE),
    material: 'pad',
  }));

/** Where the fingers stand when the claw is empty and closed. */
export const CLOSED = 0.014;
/** A finger that a servo moves in and out. `strength` in newtons. */
export const fingerJoint = (
  id: string,
  side: Side,
  anchor: Vec3,
  strength: number,
): PoweredJoint => ({
  id,
  type: 'slider',
  parent: 'claw',
  child: id,
  anchor,
  axis: [0, 0, outOf(side)],
  min: 0.012,
  max: 0.058,
  drive: { type: 'servo', strength },
  speed: 0.17,
});

/** How far the pads sit above the lower edge of the piece they hold. */
const GRIP_BLOCK_AT = 0.004;
const GRIP_CONE_AT = 0.04;
/** Pieces are let go this far above their support. */
const RELEASE_GAP = 0.002;
const OPEN_WIDE = 0.056;
const OPEN_IN_CONTAINER = 0.046;

/**
 * The ready positions of a claw. `joints` brings the lower edge of its pads to a height above the
 * mat. `underCone` is the height of what this robot sets a cone on.
 */
export function clawPoses(
  start: Pose['joints'],
  joints: (padHeight: number) => Pose['joints'],
  underCone: number,
): Record<PoseName, Pose> {
  const pose = (padHeight: number, open: number): Pose => ({ joints: joints(padHeight), open });
  return {
    // Everything inside the 20-inch cube.
    start: { joints: start, open: OPEN_IN_CONTAINER },
    'pickup-block': pose(GRIP_BLOCK_AT, OPEN_WIDE),
    'pickup-cone': pose(GRIP_CONE_AT, OPEN_WIDE),
    // High enough to swing a cone over the container's rim.
    carry: pose(0.195, OPEN_WIDE),
    'place-1': pose(CONTAINER.floor + GRIP_BLOCK_AT + RELEASE_GAP, OPEN_IN_CONTAINER),
    'place-2': pose(
      CONTAINER.floor + BLOCK.height + GRIP_BLOCK_AT + RELEASE_GAP,
      OPEN_IN_CONTAINER,
    ),
    'place-cone': pose(underCone + GRIP_CONE_AT + RELEASE_GAP, OPEN_IN_CONTAINER),
  };
}
