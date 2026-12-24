import { clamp, dot, rotate } from '../shared/math';
import type { RobotDefinition } from '../robots/types';
import type { RobotState } from '../sim/types';

/** Seconds in which the robot follows a change of power on the flat mat (measured). */
const FOLLOWS = 0.11;
/** A small lag is normal, for example with a full load. Share of the expected speed. */
const NORMAL_LAG = 0.15;
/** Extra power per second for each share of the top speed that is missing. */
const GAIN = 10;
/** Seconds in which most of the extra power is forgotten once the key is up. */
const MEMORY = 1.5;

/**
 * Adds power where the robot is slower than its driver wants, as on the slope of the bumper. Real
 * teams program it like that: the motors count their turns, and `RUN_USING_ENCODER` keeps the speed.
 */
export class SpeedKeeper {
  private readonly topSpeed: number;
  /** Where the speed would be by now on the flat mat. */
  private expected = 0;
  private extra = 0;
  private direction = 0;

  constructor({ driveMotor, wheels }: RobotDefinition) {
    this.topSpeed = driveMotor.freeSpeed * (wheels[0]?.radius ?? 0);
  }

  /**
   * The power for the wanted speed, both as a share of the most. While the key is up the robot gets
   * no extra power, but it is remembered for a moment: someone who climbs the bumper with short taps
   * gets on a little with each of them.
   */
  power(wanted: number, isHeld: boolean, robot: RobotState, dt: number): number {
    if (wanted * this.direction < 0) this.extra = 0;
    this.direction = Math.sign(wanted) || this.direction;
    this.expected += ((wanted - this.expected) * dt) / FOLLOWS;
    const speed = dot(robot.velocity, rotate(robot.rotation, [1, 0, 0])) / this.topSpeed;
    const missing = (this.expected - speed) * this.direction;
    const normal = NORMAL_LAG * Math.abs(this.expected);
    const lag = Math.sign(missing) * Math.max(0, Math.abs(missing) - normal);
    if (!isHeld) this.extra *= 1 - dt / MEMORY;
    // Together never more than the whole motor.
    this.extra = clamp(this.extra + GAIN * lag * dt, 0, 1 - Math.abs(wanted));
    return isHeld ? wanted + this.direction * this.extra : wanted;
  }
}
