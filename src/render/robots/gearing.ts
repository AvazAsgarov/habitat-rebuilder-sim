/** Turns the gears that no physics knows, so that their teeth always fit into the gear they drive. */
import { conjugate, fromAxisAngle, multiply, type Quat, type Transform } from '../../shared/math';
import { compose } from '../../shared/transform';
import type { Gearing } from './types';

/** Angle around the z axis of `on` that `by` has turned, in radians. */
export function swing(on: Quat, by: Quat): number {
  const [, , z, w] = multiply(conjugate(on), by);
  return 2 * Math.atan2(z, w);
}

/** The place of body `i` in one entry of SceneFrame.robots. */
export function transformAt(values: Float32Array, i: number): Transform {
  const [x, y, z, a, b, c, d] = values.subarray(i * 7, i * 7 + 7);
  return { position: [x!, y!, z!], rotation: [a!, b!, c!, d!] };
}

/** Where a gear is now, from the places of the two parts that it stands between. */
export const placeGear = (gear: Gearing, on: Transform, by: Transform): Transform =>
  compose(on, {
    position: gear.at,
    rotation: fromAxisAngle([0, 0, 1], gear.turn + gear.ratio * swing(on.rotation, by.rotation)),
  });
