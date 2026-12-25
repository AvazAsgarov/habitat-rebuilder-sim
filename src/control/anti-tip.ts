import { rotate, type Vec3 } from '../shared/math';
import type { RobotState } from '../sim/types';
import { degrees } from '../spec/units';

/** On the bumper no robot tilts more than 19 degrees (measured), also with its arm up. */
const REARS = Math.sin(degrees(25));
const DOWN = Math.sin(degrees(8));
/** Upwards share of its own up direction when a robot has fallen, and its wheels no longer help. */
const FALLEN = Math.cos(degrees(70));
/** With so little power no robot lifts its front at a wall, in any ready position (measured). */
const CAREFUL = 0.35;
/** Metres. The program itself drives a robot back by less than this. */
const ELSEWHERE = 0.5;

/** Where a robot reared up, and the direction in which it drove. */
interface Reared {
  readonly at: Vec3;
  readonly way: number;
}

export interface AntiTipMemory {
  readonly isUp: boolean;
  readonly reared: Reared | null;
}

/**
 * Brings a robot down that rears up at a wall. The back wheels go on pushing while the front climbs,
 * and the robot falls on its back. So the program drives the wheels back under the robot until it is
 * down again. The Control Hub feels its tilt, and many teams program this.
 */
export class AntiTip {
  private isUp = false;
  /** The last time that it reared up, as long as that still matters. */
  private reared: Reared | null = null;

  save(): AntiTipMemory {
    const { isUp, reared } = this;
    return { isUp, reared };
  }

  restore({ isUp, reared }: AntiTipMemory): void {
    Object.assign(this, { isUp, reared });
  }

  forget(): void {
    this.isUp = false;
    this.reared = null;
  }

  /** The power for driving that brings the robot down, or null while it stands well enough. */
  power({ position, rotation }: RobotState): number | null {
    const nose = rotate(rotation, [1, 0, 0])[1];
    const hasFallen = rotate(rotation, [0, 1, 0])[1] < FALLEN;
    if (Math.abs(nose) > REARS) {
      if (!this.isUp) this.reared = { at: position, way: Math.sign(nose) };
      this.isUp = true;
    }
    if (Math.abs(nose) < DOWN || hasFallen) this.isUp = false;
    return this.isUp ? -Math.sign(nose) : null;
  }

  /**
   * The most power for driving on. Where the robot has just reared up it is little, or the robot
   * would climb the same wall again and again while the key is down. Letting go of the key ends
   * that, and so does getting away from the place.
   */
  most(way: number, { position }: RobotState): number {
    if (!this.reared) return 1;
    const { at } = this.reared;
    const isElsewhere = Math.hypot(position[0] - at[0], position[2] - at[2]) > ELSEWHERE;
    if (way !== this.reared.way || isElsewhere) this.reared = null;
    return this.reared ? CAREFUL : 1;
  }
}
