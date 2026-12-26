/** Claw fingers that move together like a geared pair and squeeze with a limited force. */
import { clamp } from '../../shared/math';
import type { PoweredJoint } from '../../robots/types';

/** Each finger hangs on a spring this stiff (rad/s together with its mass). */
const STIFFNESS = 120;
export const FINGER_DAMPING = 0.3;

export const fingerStiffness = (mass: number): number => mass * STIFFNESS * STIFFNESS;

/** How far a spring target may lead its finger: more would squeeze harder than allowed. */
export const reachOf = (force: number, mass: number): number => force / fingerStiffness(mass);

export interface ClawState {
  /** Where the servo wants the fingers now, on its way to open or closed. */
  position: number;
}

/**
 * Next spring target for every finger. All get the same one, measured from their shared middle, so
 * a finger that is pushed aside is pulled back while the squeeze stays the same.
 */
export function clawTarget(
  state: ClawState,
  goal: number,
  joint: PoweredJoint,
  reach: number,
  fingers: readonly number[],
  dt: number,
): number {
  const step = joint.speed * dt;
  const middle = fingers.reduce((sum, position) => sum + position, 0) / fingers.length;
  state.position += clamp(goal - state.position, -step, step);
  state.position = clamp(state.position, middle - reach, middle + reach);
  return state.position;
}
