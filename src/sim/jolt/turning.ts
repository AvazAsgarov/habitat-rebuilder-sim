/**
 * Keeps a turning robot and its load together. The engine moves each body straight ahead for one
 * step, so in a turn everything drifts outwards. Joints pull the robot's parts back, but a piece
 * held by friction would creep out of the claw: 7 mm per turn, and a cone falls after a few turns.
 */
import { sub } from '../../shared/math';
import { cross } from '../../shared/transform';
import type { SimBody } from './body';
import type { Engine } from './engine';

/** Slower than this (rad/s) the drift is under a micrometre per step. */
const HARDLY_TURNS = 0.1;

export const isTurning = (frame: SimBody): boolean => Math.hypot(...frame.spin) > HARDLY_TURNS;

/** Shifts all bodies by the bend of their path, right before the step that leaves it out. */
export function bendPaths(
  engine: Engine,
  frame: SimBody,
  bodies: Iterable<SimBody>,
  dt: number,
): void {
  const half = (dt * dt) / 2;
  for (const body of bodies) {
    if (body === frame) continue;
    const bend = cross(frame.spin, sub(body.velocity, frame.velocity));
    const [x, y, z] = body.position;
    engine.move(body, [x + bend[0] * half, y + bend[1] * half, z + bend[2] * half]);
  }
}
