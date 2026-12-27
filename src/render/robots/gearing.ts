/** Turns the gears that no physics knows, so that their teeth always fit into the gear they drive. */
import {
  conjugate,
  dot,
  fromAxisAngle,
  multiply,
  rotate,
  sub,
  type Quat,
  type Transform,
  type Vec3,
} from '../../shared/math';
import { compose } from '../../shared/transform';
import type { Gearing } from './types';

/** Angle around the z axis of `on` that `by` has turned, in radians. */
export function swing(on: Quat, by: Quat): number {
  const [, , z, w] = multiply(conjugate(on), by);
  return 2 * Math.atan2(z, w);
}

/** Metres that `by` has gone along this way, as seen from `on`. */
const gone = (on: Transform, by: Transform, way: Vec3): number =>
  dot(rotate(conjugate(on.rotation), sub(by.position, on.position)), way);

/** The place of body `i` in one entry of SceneFrame.robots. */
export function transformAt(values: Float32Array, i: number): Transform {
  const [x, y, z, a, b, c, d] = values.subarray(i * 7, i * 7 + 7);
  return { position: [x!, y!, z!], rotation: [a!, b!, c!, d!] };
}

/** Where a gear is now, from the places of the two parts that it stands between. */
export function placeGear(gear: Gearing, on: Transform, by: Transform): Transform {
  const { at, seat, slide, turn, ratio } = gear;
  const moved = slide ? gone(on, by, slide) : swing(on.rotation, by.rotation);
  const spin = fromAxisAngle([0, 0, 1], turn + ratio * moved);
  return compose(on, { position: at, rotation: seat ? multiply(seat, spin) : spin });
}
