import { headingOf, wrapAngle } from '../../shared/math';
import type { RobotState, WorldState } from '../../sim/types';
import { degrees } from '../../spec/units';
import { handTouches } from './touching';

/** Seconds of driving or turning without getting on. */
const PATIENCE = 2;
/** Metres from where its hand met the bumper. Further away the robot got on, or it drove off. */
const AT_FOOT = 0.15;
/** A robot that has turned by so much is not held. A hand that drags only makes it slow. */
const TURNED = degrees(20);
/** A hand bounces at the foot of the bumper. After so many seconds in the air it has gone. */
const BOUNCES = 1;

/** What the player wants while the hand is at the bumper. */
export type HandKey = 'drive' | 'turn';

export interface HandMemory {
  readonly from: readonly [x: number, z: number, heading: number] | null;
  readonly seconds: number;
  readonly apart: number;
  readonly needsHelp: boolean;
}

/**
 * Notices a robot whose low hand holds it at the bumper: the hand gets there before the wheels, so
 * that they never get on, or it lies against the bumper and stops the robot from turning.
 */
export class HandWatch {
  /** True from the moment the hint should appear until the hand is off the bumper. */
  needsHelp = false;
  /** Where the robot was when its hand met the bumper. */
  private from: HandMemory['from'] = null;
  /** Seconds with a key down since then. */
  private seconds = 0;
  /** Seconds since the hand last touched the bumper. */
  private apart = 0;

  save(): HandMemory {
    const { from, seconds, apart, needsHelp } = this;
    return { from, seconds, apart, needsHelp };
  }

  restore({ from, seconds, apart, needsHelp }: HandMemory): void {
    Object.assign(this, { from, seconds, apart, needsHelp });
  }

  private forget(): void {
    this.restore({ from: null, seconds: 0, apart: 0, needsHelp: false });
  }

  /** Returns `needsHelp`. */
  update(state: WorldState, robot: RobotState, key: HandKey | null, dt: number): boolean {
    const [x, , z] = robot.position;
    const heading = headingOf(robot.rotation);
    const { from } = this;
    if (from && Math.hypot(x - from[0], z - from[1]) > AT_FOOT) this.forget();
    if (from && key === 'turn' && Math.abs(wrapAngle(heading - from[2])) > TURNED) this.forget();
    if (robot.rescueIn === null && handTouches(state, robot, (ref) => ref === 'bumper')) {
      this.from ??= [x, z, heading];
      this.apart = 0;
    } else {
      this.apart += dt;
      if (this.apart > BOUNCES) this.forget();
    }
    if (this.from && key) this.seconds += dt;
    if (this.seconds >= PATIENCE) this.needsHelp = true;
    return this.needsHelp;
  }
}
