import { clamp } from '../shared/math';

/** A small lag is normal, for example with a full load. Share of the expected speed. */
const NORMAL_LAG = 0.15;
/** Seconds in which the robot follows a change of power on the flat mat (measured). */
const FOLLOWS = 0.11;
/** Seconds in which most of the extra power is forgotten once the key is up. */
const MEMORY = 1.5;
/** Extra power that no longer comes from a start or a load. */
const STRAIN = 0.1;

/** How a movement answers the power on the flat mat. */
export interface Answer {
  /** Speed at the whole power, without friction. */
  readonly topSpeed: number;
  /** Power that only beats the friction. */
  readonly friction: number;
  /** Extra power per second for each share of the top speed that is missing. */
  readonly gain: number;
  /** Extra power never lifts the whole above this. */
  readonly most: number;
  /** After so many seconds of strain on level ground the keeper gives up until the key is up. */
  readonly patience: number;
}

/** What a keeper knows from the steps before. */
export interface KeeperMemory {
  /** Where the speed would be by now on the flat mat, as a share of the top speed. */
  readonly expected: number;
  readonly extra: number;
  readonly direction: number;
  readonly strained: number;
}

/**
 * Adds power where the robot is slower than its driver wants, as on the slope of the bumper. Real
 * teams program it like that: the motors count their turns, and `RUN_USING_ENCODER` keeps the speed.
 */
export class SpeedKeeper {
  private expected = 0;
  private extra = 0;
  private direction = 0;
  private strained = 0;

  constructor(private readonly answer: Answer) {}

  save(): KeeperMemory {
    const { expected, extra, direction, strained } = this;
    return { expected, extra, direction, strained };
  }

  restore({ expected, extra, direction, strained }: KeeperMemory): void {
    Object.assign(this, { expected, extra, direction, strained });
  }

  /** For a robot that was lifted: what it needed before says nothing about the place it comes to. */
  forget(): void {
    this.expected = 0;
    this.extra = 0;
    this.strained = 0;
  }

  /**
   * The power for the wanted speed, both as a share of the most. While the key is up the robot gets
   * no extra power, but it is remembered for a moment: someone who climbs the bumper with short taps
   * gets on a little with each of them.
   *
   * A robot on level ground that needs extra power for long stands at a wall or pushes another robot.
   * On the bumper it tilts.
   */
  power(wanted: number, isHeld: boolean, speed: number, isLevel: boolean, dt: number): number {
    const { topSpeed, friction, gain, most, patience } = this.answer;
    if (wanted * this.direction < 0) this.extra = 0;
    this.direction = Math.sign(wanted) || this.direction;
    const goal = Math.sign(wanted) * Math.max(0, Math.abs(wanted) - friction);
    this.expected += ((goal - this.expected) * dt) / FOLLOWS;
    const missing = (this.expected - speed / topSpeed) * this.direction;
    const normal = NORMAL_LAG * Math.abs(this.expected);
    const lag = Math.sign(missing) * Math.max(0, Math.abs(missing) - normal);
    if (!isHeld) this.extra *= 1 - dt / MEMORY;
    if (!isHeld) this.strained = 0;
    else if (isLevel && this.extra > STRAIN) this.strained += dt;
    const room = this.strained > patience ? 0 : Math.max(0, most - Math.abs(wanted));
    this.extra = clamp(this.extra + gain * lag * dt, 0, room);
    return isHeld ? wanted + this.direction * this.extra : wanted;
  }
}
