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

/** A camera that follows the robot softly and always looks the same way, so that nobody gets lost. */
export function walkAlong(): (t: number, seen: Seen) => Shot {
  let [x, z, last] = [0, 0, -1];
  return (t, { robot, tool }) => {
    const [toX, toZ] = [(robot[0] + tool[0]) / 2, (robot[2] + tool[2]) / 2];
    if (t < last || last < 0) [x, z] = [toX, toZ];
    const share = 1 - Math.exp(-4.5 * Math.max(0, t - last));
    [x, z, last] = [x + (toX - x) * share, z + (toZ - z) * share, t];
    // The wheels stay above the strip with the keys, also on the way back, and the claw stays below
    // the words
    return { eye: [x + 0.52, 0.74, z + 1.07], at: [x - 0.08, 0.08, z + 0.07], fov: 43 };
  };
}
