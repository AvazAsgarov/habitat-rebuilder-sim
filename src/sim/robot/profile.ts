/** Movement of a joint's target with a soft start and stop, so that a held piece does not swing. */

export interface Motion {
  position: number;
  velocity: number;
}

/** Advances one step towards `goal`, never faster than `maxSpeed`, without running past it. */
export function advance(
  motion: Motion,
  goal: number,
  maxSpeed: number,
  acceleration: number,
  dt: number,
): void {
  const distance = goal - motion.position;
  const change = acceleration * dt;
  if (Math.abs(distance) <= change * dt && Math.abs(motion.velocity) <= 2 * change) {
    motion.position = goal;
    motion.velocity = 0;
    return;
  }
  // Fastest speed from which the remaining distance is still enough to stop, in whole steps.
  const half = change / 2;
  const stopping = Math.sqrt(half * half + 2 * acceleration * Math.abs(distance)) - half;
  const wanted = Math.sign(distance) * Math.min(maxSpeed, stopping);
  const difference = wanted - motion.velocity;
  motion.velocity += Math.sign(difference) * Math.min(Math.abs(difference), change);
  motion.position += motion.velocity * dt;
}

/** Where a movement ends if it brakes from now on. */
export const stoppingPoint = (motion: Motion, acceleration: number): number =>
  motion.position + (motion.velocity * Math.abs(motion.velocity)) / (2 * acceleration);
