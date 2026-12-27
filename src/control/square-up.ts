/** Turns a robot on the bumper until it looks across, because a slanted one does not get over. */
import { clamp, headingOf, wrapAngle } from '../shared/math';
import type { RobotState } from '../sim/types';
import { degrees } from '../spec/units';
import { isOnBumper } from './bumper';

const QUARTER = Math.PI / 2;
/** Further off than this it cannot get over, so it turns before it drives. */
const ALONG = degrees(50);
/** Turning power for each radian that is missing, against each rad/s of turning, and at most. */
const STRENGTH = 3;
const DAMPING = 0.05;
const MOST = 0.35;
/** After so many seconds in which the robot turned by less than this, it obeys its driver again. */
const PATIENCE = 0.5;
const PROGRESS = degrees(3);

/** The shorter turn to one of the two directions across the bumper. */
function missing({ rotation }: RobotState): number {
  const heading = headingOf(rotation);
  return wrapAngle((heading < 0 ? -1 : 1) * QUARTER - heading);
}

export interface SquareUp {
  readonly turn: number;
  /** The robot points so far along the bumper that it should not drive yet. */
  readonly waits: boolean;
}

/**
 * Turns a robot on the bumper until it looks across, and gives null beside it. The bumper pushes
 * the front of a slanted robot aside, until it stands along the bumper and cannot get over. A real
 * robot knows its place from the turns of its wheels, and its heading from the gyro in the Control
 * Hub.
 */
export function squareUp(robot: RobotState): SquareUp | null {
  if (!isOnBumper(robot)) return null;
  const error = missing(robot);
  return {
    turn: clamp(STRENGTH * error - DAMPING * robot.yawRate, -MOST, MOST),
    waits: Math.abs(error) > ALONG,
  };
}

export interface SquaringMemory {
  readonly least: number;
  readonly seconds: number;
}

/**
 * Waits with driving until the robot has turned, but only while it does turn. Where the bumper or a
 * wall is in the way, the key of the driver counts again.
 */
export class Squaring {
  private least = Infinity;
  private seconds = 0;

  save(): SquaringMemory {
    const { least, seconds } = this;
    return { least, seconds };
  }

  restore({ least, seconds }: SquaringMemory): void {
    Object.assign(this, { least, seconds });
  }

  forget(): void {
    this.least = Infinity;
    this.seconds = 0;
  }

  /** Call it in every step in which the driver wants to drive. */
  update(robot: RobotState, dt: number): SquareUp | null {
    const square = squareUp(robot);
    if (!square?.waits) {
      this.forget();
      return square;
    }
    const error = Math.abs(missing(robot));
    this.seconds += dt;
    if (this.seconds < PATIENCE && error < this.least - PROGRESS) {
      this.least = error;
      this.seconds = 0;
    }
    return { ...square, waits: this.seconds < PATIENCE };
  }
}
