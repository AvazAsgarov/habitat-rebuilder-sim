import { degrees } from '../spec/units';

/** Slower than this (rad/s) for this many seconds, with the key down, means that it is stuck. */
const STUCK_BELOW = degrees(10);
const STUCK_AFTER = 0.4;
/** Seconds back, and at most so many seconds of full power forward again. */
const BACK = 0.25;
const FORWARD = 0.5;

export interface SwingMemory {
  readonly stuck: number;
  readonly since: number;
}

/**
 * Takes a swing. A robot that stands along the bumper turns until two of its wheels lean sideways on
 * the foot of the bumper. From there its strength is not enough, but with a run-up it is. So it turns
 * back a little and comes again with full power, as you rock a car out of snow.
 */
export class Swing {
  private stuck = 0;
  /** Seconds since the swing began. */
  private since = Infinity;

  save(): SwingMemory {
    const { stuck, since } = this;
    return { stuck, since };
  }

  restore({ stuck, since }: SwingMemory): void {
    Object.assign(this, { stuck, since });
  }

  forget(): void {
    this.stuck = 0;
    this.since = Infinity;
  }

  /** The power for a turn along the bumper, or null while no swing is needed. */
  power(direction: number, yawRate: number, dt: number): number | null {
    const isStuck = yawRate * direction < STUCK_BELOW;
    this.since += dt;
    if (this.since < BACK) return -direction;
    if (this.since < BACK + FORWARD) return direction;
    this.stuck = isStuck ? this.stuck + dt : 0;
    if (this.stuck < STUCK_AFTER) return null;
    this.stuck = 0;
    this.since = 0;
    return -direction;
  }
}
