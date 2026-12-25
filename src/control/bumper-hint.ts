import type { RobotState } from '../sim/types';
import { BUMPER } from '../spec/field';

/** What to tell a driver who does not get over the bumper. */
export const BUMPER_HINT = 'Turn to face across the bumper. Then drive.';

/** Seconds of driving without getting on. A slow crossing never stands still for so long. */
const PATIENCE = 2;
/** Metres across the bumper that count as getting on. */
const PROGRESS = 0.05;

export const isOnBumper = ({ footprint }: RobotState): boolean => {
  const places = footprint.map(([, z]) => z - BUMPER.centerZ);
  return Math.min(...places) < BUMPER.width / 2 && Math.max(...places) > -BUMPER.width / 2;
};

export interface BumperMemory {
  readonly from: number | null;
  readonly seconds: number;
  readonly needsHelp: boolean;
}

/** Notices a robot that drives on the bumper and does not get across. */
export class BumperWatch {
  /** True from the moment the hint should appear until the robot is off the bumper. */
  needsHelp = false;
  /** Where the robot last got on, or null beside the bumper. */
  private from: number | null = null;
  private seconds = 0;

  save(): BumperMemory {
    const { from, seconds, needsHelp } = this;
    return { from, seconds, needsHelp };
  }

  restore({ from, seconds, needsHelp }: BumperMemory): void {
    Object.assign(this, { from, seconds, needsHelp });
  }

  /** Returns `needsHelp`. The key counts, not the power: the program may hold the robot back. */
  update(robot: RobotState, wantsToDrive: boolean, dt: number): boolean {
    if (!isOnBumper(robot)) {
      this.from = null;
      return (this.needsHelp = false);
    }
    const across = robot.position[2];
    if (this.from === null || Math.abs(across - this.from) > PROGRESS) {
      this.from = across;
      this.seconds = 0;
    }
    if (wantsToDrive) this.seconds += dt;
    if (this.seconds >= PATIENCE) this.needsHelp = true;
    return this.needsHelp;
  }
}
