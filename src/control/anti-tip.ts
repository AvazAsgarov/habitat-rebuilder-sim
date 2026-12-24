import { rotate } from '../shared/math';
import type { RobotState } from '../sim/types';
import { degrees } from '../spec/units';

/** On the bumper no robot tilts more than 19 degrees (measured), also with its arm up. */
const REARS = Math.sin(degrees(25));
const DOWN = Math.sin(degrees(8));

/**
 * Takes the power off a robot that rears up, until it is down again. At a wall the back wheels go on
 * pushing while the front climbs, and with the arm up the robot falls on its back. The Control Hub
 * knows its tilt from its gyro, and many teams program this.
 */
export class AntiTip {
  private isUp = false;

  forget(): void {
    this.isUp = false;
  }

  /** True while power in this direction would lift the robot further. Back down it may drive. */
  holds({ rotation }: RobotState, direction: number): boolean {
    const nose = rotate(rotation, [1, 0, 0])[1];
    const lifted = nose * Math.sign(direction);
    if (lifted > REARS) this.isUp = true;
    if (Math.abs(nose) < DOWN) this.isUp = false;
    return this.isUp && lifted > 0;
  }
}
