import { clamp } from '../shared/math';

/** A small lag is normal, for example with a full load. Share of the expected speed. */
const NORMAL_LAG = 0.15;
/** Seconds in which the robot follows a change of power on the flat mat (measured). */
const FOLLOWS = 0.11;
/** Seconds in which most of the extra power is forgotten once the key is up. */
const MEMORY = 1.5;

/** How a movement answers the power on the flat mat. */
export interface Answer {
  /** Speed at the whole power, without friction. */
  readonly topSpeed: number;
  /** Power that only beats the friction. */
  readonly friction: number;
  /** Extra power per second for each share of the top speed that is missing. */
  readonly gain: number;
}

/**
 * Adds power where the robot is slower than its driver wants, as on the slope of the bumper. Real
 * teams program it like that: the motors count their turns, and `RUN_USING_ENCODER` keeps the speed.
 */
export class SpeedKeeper {
  /** Where the speed would be by now on the flat mat, as a share of the top speed. */
  private expected = 0;
  private extra = 0;
  private direction = 0;

  constructor(private readonly answer: Answer) {}

  /**
   * The power for the wanted speed, both as a share of the most. While the key is up the robot gets
   * no extra power, but it is remembered for a moment: someone who climbs the bumper with short taps
   * gets on a little with each of them.
   */
  power(wanted: number, isHeld: boolean, speed: number, dt: number): number {
    const { topSpeed, friction, gain } = this.answer;
    if (wanted * this.direction < 0) this.extra = 0;
    this.direction = Math.sign(wanted) || this.direction;
    const goal = Math.sign(wanted) * Math.max(0, Math.abs(wanted) - friction);
    this.expected += ((goal - this.expected) * dt) / FOLLOWS;
    const missing = (this.expected - speed / topSpeed) * this.direction;
    const normal = NORMAL_LAG * Math.abs(this.expected);
    const lag = Math.sign(missing) * Math.max(0, Math.abs(missing) - normal);
    if (!isHeld) this.extra *= 1 - dt / MEMORY;
    // Together never more than the whole motor.
    this.extra = clamp(this.extra + gain * lag * dt, 0, 1 - Math.abs(wanted));
    return isHeld ? wanted + this.direction * this.extra : wanted;
  }
}
