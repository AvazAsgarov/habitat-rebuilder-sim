/** Notices a robot that lies on its back, its side or its nose. No drive key gets it up again. */
import { tiltAngle } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { degrees } from '../../spec/units';

/** On the bumper no robot leans more than 19 degrees, and one that rears up at a wall catches itself. */
const LIES = degrees(60);
/** Upright enough to drive on. In between, whatever was said before stays. */
const STANDS = degrees(30);
/** Seconds on its side. A robot that another one lifts for a moment often falls back on its wheels. */
const PATIENCE = 1;

export interface FallenMemory {
  readonly hasFallen: boolean;
  readonly seconds: number;
}

export class FallenWatch {
  /** True from the moment the hint should appear until the robot stands or gets help. */
  hasFallen = false;
  private seconds = 0;

  save(): FallenMemory {
    const { hasFallen, seconds } = this;
    return { hasFallen, seconds };
  }

  restore({ hasFallen, seconds }: FallenMemory): void {
    Object.assign(this, { hasFallen, seconds });
  }

  /** Returns `hasFallen`. */
  update({ rotation, rescueIn }: RobotState, dt: number): boolean {
    const tilt = tiltAngle(rotation);
    this.seconds = tilt > LIES ? this.seconds + dt : 0;
    if (tilt < STANDS || rescueIn !== null) this.restore({ hasFallen: false, seconds: 0 });
    else if (this.seconds >= PATIENCE) this.hasFallen = true;
    return this.hasFallen;
  }
}
