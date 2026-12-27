/** One half of the field is the other one in a mirror, and so is a robot that drives there. */
import type { RobotDefinition } from '../robots/types';
import { multiply, type Quat } from '../shared/math';
import { STRIDE } from '../sim/frame';

/** Half a turn about the upright axis. */
const ABOUT: Quat = [0, 1, 0, 0];

/**
 * All parts and wheels of a robot, seen in a mirror between the two halves. What was on its left is
 * now on its right, so the two sides of the robot change places as well.
 */
export function mirrored(pose: Float32Array, { parts, wheels }: RobotDefinition): Float32Array {
  const ids = [...parts, ...wheels].map(({ id }) => id);
  const result = new Float32Array(pose.length);
  ids.forEach((id, body) => {
    const from = ids.indexOf(twinOf(id)) * STRIDE;
    const [x, y, z, a, b, c, w] = pose.subarray(from, from + STRIDE);
    const rotation = multiply([a!, -b!, -c!, w!], ABOUT);
    result.set([-x!, y!, z!, ...rotation], body * STRIDE);
  });
  return result;
}

/** The same part on the other side of the robot. One in the middle is its own twin. */
const twinOf = (id: string): string =>
  id.endsWith('left')
    ? id.replace(/left$/, 'right')
    : id.endsWith('right')
      ? id.replace(/right$/, 'left')
      : id;
