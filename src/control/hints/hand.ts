import type { BodyRef, RobotState, WorldState } from '../../sim/types';

/** Seconds of driving without getting on. */
const PATIENCE = 2;
/** Metres from where its hand met the bumper. Further away the robot got on, or it drove off. */
const AT_FOOT = 0.15;
/** A hand bounces at the foot of the bumper. After so many seconds in the air it has gone. */
const BOUNCES = 1;

export interface HandMemory {
  readonly from: readonly [x: number, z: number] | null;
  readonly seconds: number;
  readonly apart: number;
  readonly needsHelp: boolean;
}

/** Notices a robot whose low hand meets the bumper before its wheels do, so that they never get on. */
export class HandWatch {
  /** True from the moment the hint should appear until the hand is off the bumper. */
  needsHelp = false;
  /** Where the robot was when its hand met the bumper. */
  private from: HandMemory['from'] = null;
  /** Seconds with a drive key down since then. */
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
  update(state: WorldState, robot: RobotState, wantsToDrive: boolean, dt: number): boolean {
    const [x, , z] = robot.position;
    const { from } = this;
    if (from && Math.hypot(x - from[0], z - from[1]) > AT_FOOT) this.forget();
    if (robot.rescueIn === null && handMeetsBumper(state, robot)) {
      this.from ??= [x, z];
      this.apart = 0;
    } else {
      this.apart += dt;
      if (this.apart > BOUNCES) this.forget();
    }
    if (this.from && wantsToDrive) this.seconds += dt;
    if (this.seconds >= PATIENCE) this.needsHelp = true;
    return this.needsHelp;
  }
}

const handMeetsBumper = ({ contacts }: WorldState, { team }: RobotState): boolean => {
  const hand: BodyRef = `robot:${team}:mechanism`;
  return contacts.some(
    ({ a, b }) => (a === hand && b === 'bumper') || (b === hand && a === 'bumper'),
  );
};
