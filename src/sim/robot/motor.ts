/** Electric motors and the control loop that a robot program would run on them. */
import { clamp } from '../../shared/math';
import type { MotorSpec } from '../../spec/kit';

/** What the engine's own speed motor is told: a speed, and the most torque it may use for it. */
export interface MotorOrder {
  readonly speed: number;
  readonly limit: number;
}

/** The engine divides by the limit, so it must never be zero. */
const TINY = 1e-6;

/**
 * A DC motor at `power` (-1 to 1): its torque falls in a straight line from stall to free speed.
 * Power 0 shorts the motor, which brakes it like an FTC motor set to BRAKE.
 */
export function motorOrder(motor: MotorSpec, power: number, speed: number): MotorOrder {
  const target = power * motor.freeSpeed;
  const torque = (motor.stallTorque * Math.abs(target - speed)) / motor.freeSpeed;
  return { speed: target, limit: Math.min(motor.stallTorque, torque) + TINY };
}

/** Current drawn from the battery. A braking motor feeds itself and draws none. */
export function batteryCurrent(motor: MotorSpec, power: number, speed: number): number {
  const share = clamp(power - speed / motor.freeSpeed, -1, 1);
  return Math.max(0, power * share) * motor.stallCurrent;
}

export interface Gains {
  /** Power per unit of position error, of speed error, and of position error over time. */
  readonly position: number;
  readonly speed: number;
  readonly sum: number;
}

/** Seconds in which the sum part takes over a constant load, times the quickness of the loop. */
const SUM_TIME = 5;
/** Part of the motor's power that the sum part may use. */
const SUM_LIMIT = 0.6;

/**
 * Tunes the loop for a mechanism, as a team would: firm, but without swinging past the target.
 * `quickness` (rad/s) says how fast an error is corrected.
 */
export function tune(motor: MotorSpec, inertia: number, quickness: number): Gains {
  // A motor already resists speed by itself; add only what is missing.
  const own = motor.stallTorque / motor.freeSpeed;
  const damping = Math.max(own, 2 * quickness * inertia);
  const position = (damping * quickness) / 2 / motor.stallTorque;
  return {
    position,
    speed: (damping - own) / motor.stallTorque,
    sum: (position * quickness) / SUM_TIME,
  };
}

export interface LoopState {
  /** Power that the sum part has built up. */
  sum: number;
}

/** One step of the loop: the motor power that moves a joint along with its target. */
export function loopPower(
  state: LoopState,
  gains: Gains,
  motor: MotorSpec,
  target: { readonly position: number; readonly speed: number },
  now: { readonly position: number; readonly speed: number },
  dt: number,
): number {
  const error = target.position - now.position;
  const power =
    target.speed / motor.freeSpeed +
    gains.position * error +
    gains.speed * (target.speed - now.speed) +
    state.sum;
  // At full power the sum would only grow without helping, and the joint would run past later.
  if (Math.abs(power) < 1 || power * error < 0) {
    state.sum = clamp(state.sum + gains.sum * error * dt, -SUM_LIMIT, SUM_LIMIT);
  }
  return clamp(power, -1, 1);
}
