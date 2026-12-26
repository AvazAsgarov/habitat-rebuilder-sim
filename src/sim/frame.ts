/** How the numbers in a SceneFrame lie. Whoever reads a picture takes the order from here. */
import type { Transform } from '../shared/math';

/** Numbers per body: x y z and the quaternion x y z w. */
export const STRIDE = 7;
/** Numbers per dent: its place on the piece, and the way that the foam gives. */
export const DENT_STRIDE = 6;

/** The place of body `i`. */
export function transformAt(values: Float32Array, i: number): Transform {
  const at = i * STRIDE;
  return {
    position: [values[at]!, values[at + 1]!, values[at + 2]!],
    rotation: [values[at + 3]!, values[at + 4]!, values[at + 5]!, values[at + 6]!],
  };
}
