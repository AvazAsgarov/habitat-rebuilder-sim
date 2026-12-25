/** Positions between two recorded pictures. */

/** Numbers per body, as in a SceneFrame: x y z and the quaternion x y z w. */
export const STRIDE = 7;
/** Farther than this from one picture to the next is no movement: a rescue, or a piece that was put back. */
const JUMP = 0.2;

/**
 * `share` of the way from one picture to the next. A body that jumped stands where `jumped` has it: in
 * a replay at its old place until the jump is over.
 */
export function blend(
  from: Float32Array,
  to: Float32Array,
  share: number,
  jumped = from,
): Float32Array {
  if (share <= 0) return from.slice();
  if (share >= 1) return to.slice();
  const mixed = jumped.slice();
  for (let at = 0; at < mixed.length; at += STRIDE) {
    const way = Math.hypot(
      to[at]! - from[at]!,
      to[at + 1]! - from[at + 1]!,
      to[at + 2]! - from[at + 2]!,
    );
    if (way > JUMP) continue;
    for (let i = at; i < at + 3; i++) mixed[i] = from[i]! + share * (to[i]! - from[i]!);
    turn(mixed, from, to, at + 3, share);
  }
  return mixed;
}

/** Between two pictures nothing turns far, so a straight way between the quaternions is enough. */
function turn(
  mixed: Float32Array,
  from: Float32Array,
  to: Float32Array,
  at: number,
  share: number,
): void {
  let alike = 0;
  for (let i = at; i < at + 4; i++) alike += from[i]! * to[i]!;
  // A quaternion and its opposite are the same rotation.
  const sign = alike < 0 ? -1 : 1;
  let size = 0;
  for (let i = at; i < at + 4; i++) {
    mixed[i] = from[i]! + share * (sign * to[i]! - from[i]!);
    size += mixed[i]! * mixed[i]!;
  }
  size = Math.sqrt(size) || 1;
  for (let i = at; i < at + 4; i++) mixed[i]! /= size;
}
