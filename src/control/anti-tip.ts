import { rotate } from '../shared/math';
import type { RobotState } from '../sim/types';
import { degrees } from '../spec/units';

/** On the bumper no robot tilts more than 19 degrees (measured), also with its arm up. */
const REARS = Math.sin(degrees(25));
const DOWN = Math.sin(degrees(8));
/** Upwards share of its own up direction when a robot has fallen, and its wheels no longer help. */
const FALLEN = Math.cos(degrees(70));

export interface AntiTipMemory {
  readonly isUp: boolean;
}

/**
 * Brings a robot down that rears up at a wall. The back wheels go on pushing while the front climbs,
 * and the robot falls on its back. So the program drives the wheels back under the robot until it is
 * down again. The Control Hub feels its tilt, and many teams program this.
 */
export class AntiTip {
  private isUp = false;

  save(): AntiTipMemory {
    return { isUp: this.isUp };
  }

  restore({ isUp }: AntiTipMemory): void {
    this.isUp = isUp;
  }

  forget(): void {
    this.isUp = false;
  }

  /** The power for driving that brings the robot down, or null while it stands well enough. */
  power({ rotation }: RobotState): number | null {
    const nose = rotate(rotation, [1, 0, 0])[1];
    const hasFallen = rotate(rotation, [0, 1, 0])[1] < FALLEN;
    if (Math.abs(nose) > REARS) this.isUp = true;
    if (Math.abs(nose) < DOWN || hasFallen) this.isUp = false;
    return this.isUp ? -Math.sign(nose) : null;
  }
}
