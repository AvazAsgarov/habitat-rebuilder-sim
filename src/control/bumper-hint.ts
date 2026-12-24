import type { RobotState } from '../sim/types';
import { BUMPER } from '../spec/field';

/** What to tell a driver who does not get over the bumper. */
export const BUMPER_HINT = 'Cross straight. Do not turn on the bumper.';

/** Seconds of driving without getting on. A slow crossing never stands still for so long. */
const PATIENCE = 2;
/** Metres across the bumper that count as getting on. */
const PROGRESS = 0.05;

const isOnBumper = ({ footprint }: RobotState): boolean => {
  const places = footprint.map(([, z]) => z - BUMPER.centerZ);
  return Math.min(...places) < BUMPER.width / 2 && Math.max(...places) > -BUMPER.width / 2;
};

/** Notices a robot that drives on the bumper and does not get across. */
export class BumperWatch {
  /** Where the robot last got on, or null beside the bumper. */
  private from: number | null = null;
  private seconds = 0;
  private told = false;

  /** True once in every crossing, in the step in which the hint should appear. */
  update(robot: RobotState, dt: number): boolean {
    if (!isOnBumper(robot)) {
      this.from = null;
      this.told = false;
      return false;
    }
    const across = robot.position[2];
    if (this.from === null || Math.abs(across - this.from) > PROGRESS) {
      this.from = across;
      this.seconds = 0;
    }
    if (robot.drive.forward !== 0) this.seconds += dt;
    if (this.told || this.seconds < PATIENCE) return false;
    this.told = true;
    return true;
  }
}
