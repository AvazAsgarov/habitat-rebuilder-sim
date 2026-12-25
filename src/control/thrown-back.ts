import { dot, rotate, type Vec3 } from '../shared/math';
import type { RobotState } from '../sim/types';
import { isOnBumper } from './bumper-hint';

/** Speeds in m/s in the direction of the key: the robot gets on, or something throws it back. */
const GETS_ON = 0.05;
const BACK = -0.05;
/** A crash throws a robot back once. A second time in the same place, something holds it there. */
const HELD = 2;
/** With this power the hand leans on a wall, and the robot can still line up with it. */
const LITTLE = 0.25;
/** A lift with its hand high up swings even then. It comes to rest only without power. */
const STOPS = 3;
/** Metres around the first time that count as the same place. */
const PLACE = 0.25;

/**
 * Notices a robot that drives against something and is thrown back again and again. The bars of a
 * lift bend at a wall like a spring, and as long as the key is down the wheels bend them anew. A real
 * program sees it too: the wheels turn back although the motors drive on.
 */
export class ThrownBack {
  private way = 0;
  private at: Vec3 | null = null;
  private times = 0;
  private getsOn = false;

  forget(): void {
    this.at = null;
    this.times = 0;
    this.getsOn = false;
  }

  /** The most power for driving on. Letting go of the key gives all of it back. */
  most(way: number, robot: RobotState): number {
    const { position, rotation, velocity } = robot;
    const { at } = this;
    const isElsewhere = at && Math.hypot(position[0] - at[0], position[2] - at[2]) > PLACE;
    // On the bumper a robot slides back at times, and there it needs all its power.
    if (way !== this.way || isElsewhere || isOnBumper(robot)) this.forget();
    this.way = way;
    const speed = dot(velocity, rotate(rotation, [1, 0, 0])) * way;
    if (speed > GETS_ON) this.getsOn = true;
    if (speed < BACK && this.getsOn) {
      this.getsOn = false;
      this.at ??= position;
      this.times++;
    }
    if (this.times < HELD) return 1;
    return this.times < STOPS ? LITTLE : 0;
  }
}
