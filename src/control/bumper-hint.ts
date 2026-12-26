import { headingOf, wrapAngle } from '../shared/math';
import type { BodyRef, RobotState, WorldState } from '../sim/types';
import { BUMPER } from '../spec/field';
import { degrees } from '../spec/units';
import { touching, type WayOff } from './cone-hint';

/** What to tell a driver who does not get over the bumper. */
export const BUMPER_HINT = 'Turn to face across the bumper. Then drive.';

/** Seconds of driving without getting on. A slow crossing never stands still for so long. */
const PATIENCE = 2;
/** Metres across the bumper that count as getting on. */
const PROGRESS = 0.05;

export const isOnBumper = ({ footprint }: Pick<RobotState, 'footprint'>): boolean => {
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

/** Seconds with the same drive key held in which the robot hardly moves. */
const HELD = 3;
/** A robot that has moved or turned more than this is not held. The wheels slip, so it does wobble. */
const HARDLY = { metres: 0.05, turn: degrees(12) } as const;
/** This far away, or turned by so much, it is free. */
const FREE = { metres: 0.15, turn: degrees(25) } as const;

type Place = Readonly<Record<'x' | 'z' | 'heading', number>>;

export interface HoldMemory {
  readonly way: WayOff | null;
  readonly from: Place | null;
  readonly key: WayOff | null;
  readonly seconds: number;
}

/** Notices a robot that pieces hold: its drive key is down, and it does not get on. */
export class HoldWatch {
  /** The way that it came, from the moment the hint should appear until it is free. */
  way: WayOff | null = null;
  /** Where the robot last moved, or where it was stopped. */
  private from: Place | null = null;
  /** The drive key that counts. */
  private key: WayOff | null = null;
  private seconds = 0;

  save(): HoldMemory {
    const { way, from, key, seconds } = this;
    return { way, from, key, seconds };
  }

  restore({ way, from, key, seconds }: HoldMemory): void {
    Object.assign(this, { way, from, key, seconds });
  }

  forget(): void {
    this.restore({ way: null, from: null, key: null, seconds: 0 });
  }

  /** `key` is the drive key that is down, or null for none or both. Returns `way`. */
  update(state: WorldState, robot: RobotState, key: WayOff | null, dt: number): WayOff | null {
    if (robot.rescueIn !== null || isAtPlace(state, robot)) this.forget();
    const [x, , z] = robot.position;
    const here: Place = { x, z, heading: headingOf(robot.rotation) };
    if (isAway(here, this.from, this.way ? FREE : HARDLY)) {
      this.forget();
      this.from = here;
    }
    if (key !== this.key) this.seconds = 0;
    this.key = key;
    if (key === null) return this.way;
    this.seconds += dt;
    if (this.seconds >= HELD && touchesPiece(state, robot)) {
      this.way = key === 'forward' ? 'back' : 'forward';
    }
    return this.way;
  }
}

const isAway = (here: Place, from: Place | null, limit: typeof HARDLY | typeof FREE): boolean =>
  from === null ||
  Math.hypot(here.x - from.x, here.z - from.z) > limit.metres ||
  Math.abs(wrapAngle(here.heading - from.heading)) > limit.turn;

/**
 * It leans on something that stands firm, or has a piece in the hand or before it at a container.
 * Whoever builds there holds the key down on purpose.
 */
function isAtPlace(state: WorldState, robot: RobotState): boolean {
  const touched = touching(state, robot);
  const isPlacing = (container: BodyRef, piece: BodyRef): boolean =>
    container.startsWith('container:') && touched.includes(piece);
  return (
    touched.some((ref) => !ref.startsWith('piece:')) ||
    state.contacts.some(({ a, b }) => isPlacing(a, b) || isPlacing(b, a))
  );
}

/** A piece at the frame. One in the hand holds no robot. */
function touchesPiece({ contacts }: WorldState, { team }: RobotState): boolean {
  const isHeld = (part: BodyRef, other: BodyRef): boolean =>
    part === `robot:${team}:drivetrain` && other.startsWith('piece:');
  return contacts.some(({ a, b }) => isHeld(a, b) || isHeld(b, a));
}
