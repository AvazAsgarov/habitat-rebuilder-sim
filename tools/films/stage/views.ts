/** Where a camera of a film stands: beside a moment, beside a robot, or with somebody who walks along. */
import { IDLE_SPOTS } from '../../../src/render/idle';
import type { Vec3 } from '../../../src/shared/math';
import type { Shot } from './camera';
import { beside, type Seen } from './cues';
import { withClearView } from './sight';

type Lens = Partial<Shot> & { readonly fov: number };
/** A camera beside a moment of the match: metres ahead of the hand, above the floor, to the right. */
export const at = (mark: Seen, eye: Vec3, look: Vec3, lens: Lens): Shot => ({
  eye: beside(mark, eye),
  at: beside(mark, look),
  ...lens,
});
/** A camera beside the middle of a robot, with the axes of the field. */
export const near = ({ robot: [x, , z] }: Seen, eye: Vec3, look: Vec3, lens: Lens): Shot => ({
  eye: [x + eye[0], eye[1], z + eye[2]],
  at: [x + look[0], look[1], z + look[2]],
  ...lens,
});

/** A camera beside the place where a hand grips, with the axes of the field. */
export const by = ({ tool: [x, , z] }: Seen, eye: Vec3, look: Vec3, lens: Lens): Shot => ({
  eye: [x + eye[0], eye[1], z + eye[2]],
  at: [x + look[0], look[1], z + look[2]],
  ...lens,
});

/** Both ends of a move, turned about the hand until no cone and no bumper hides it. */
export const clear = ({ tool, things = [] }: Seen, from: Shot, to: Shot): readonly [Shot, Shot] =>
  withClearView([from, to] as const, tool, things);

/** From the frame of the robot in the hall (ahead, up, to its right) to the field. */
export function inShow([ahead, up, right]: Vec3): Vec3 {
  const [cos, sin] = [Math.cos(IDLE_SPOTS.blue.heading), Math.sin(IDLE_SPOTS.blue.heading)];
  return [
    IDLE_SPOTS.blue.x + cos * ahead + sin * right,
    up,
    IDLE_SPOTS.blue.z - sin * ahead + cos * right,
  ];
}
