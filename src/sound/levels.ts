/** How loud everything is. All loudnesses are in dB, as `loudnessOf` measures them. */
import type { Volume } from '../progress/types';
import { clamp } from '../shared/math';
import type { GearTrain } from './gears';
import type { KnockName } from './make/knocks';
import type { Signal } from './make/signals';

/** Each step sounds a little more than half as loud as the next one. */
export const VOLUME_DB: Record<Exclude<Volume, 0>, number> = { 1: -16, 2: -8, 3: 0 };

/** The start is the loudest thing there is. What comes often is quiet. */
export const SIGNAL_DB: Record<Signal, number> = {
  start: -10,
  end: -12,
  count: -15,
  'last-seconds': -17,
  tick: -22,
  whistle: -17,
  tree: -14,
  ahead: -16,
  behind: -17,
  loss: -16,
  cone: -17,
  'block-2': -17,
  'block-1': -17,
};
/** So much quieter is what the opponent did. */
export const FAR_DB = -9;

/** A blow of so many m/s has the first loudness. Below that it is quieter, above it never louder. */
interface Force {
  readonly db: number;
  readonly at: number;
  /** dB less for half the speed. */
  readonly half: number;
}
export const KNOCK_FORCE: Record<KnockName, Force> = {
  // A robot that is hit gives way, so even at full speed the other one loses only half of it.
  crash: { db: -15, at: 0.9, half: 7 },
  wall: { db: -17, at: 1.5, half: 7 },
  snap: { db: -16, at: 1, half: 6 },
  bump: { db: -23, at: 0.8, half: 8 },
  'foam-box': { db: -23, at: 2.2, half: 7 },
  'foam-foam': { db: -27, at: 2.2, half: 7 },
  'foam-mat': { db: -26, at: 2.2, half: 7 },
  grab: { db: -27, at: 1, half: 6 },
  clack: { db: -29, at: 1, half: 6 },
};
/** Below this nobody hears anything while a motor runs. */
const FAINT = -46;

/** Loudness of a blow, or null for one that nobody would hear. */
export function blowDb(name: KnockName, speed: number): number | null {
  const { db, at, half } = KNOCK_FORCE[name];
  const loudness = db + half * Math.log2(Math.min(1, speed / at));
  return loudness >= FAINT ? loudness : null;
}

/** Slower than this share of its full speed, a motor only holds what it holds. */
const HOLDS = 0.012;
/** dB that a motor without load is quieter. Its teeth hardly press on each other. */
const EASY = 5;

/**
 * Loudness of a motor in dB, or null while it stands. Twice as fast is 6 dB more, as is measured at
 * gearboxes.
 */
export function motorDb(train: GearTrain, turns: number, load: number): number | null {
  const share = Math.abs(turns) / train.full;
  if (!(share >= HOLDS)) return null;
  return train.level + 6 * Math.log2(Math.min(share, 1.3)) - EASY * (1 - clamp(load, 0, 1));
}

/** Hz. A motor that turns fast or works hard sounds brighter. */
export const motorBrightness = (train: GearTrain, turns: number, load: number): number =>
  train.bright *
  (0.2 + 0.46 * clamp(Math.abs(turns) / train.full, 0, 1) + 0.34 * clamp(load, 0, 1));

/** A servo that only holds. It is heard when everything else is silent, and otherwise it is not. */
export const HUM_DB = -43;

/** The wheels: on foam a soft rush, on the rubber of the bumper more of it, and louder when they slip. */
export const FLOOR = { roll: -26, slip: -23, bumper: -25 } as const;
const FULL_SPEED = 1.4;
export const rollDb = (speed: number): number =>
  FLOOR.roll + 9 * Math.log2(Math.max(speed, 1e-3) / FULL_SPEED);
export const bumperDb = (speed: number, share: number): number =>
  FLOOR.bumper + 7 * Math.log2(Math.max(speed, 1e-3) / FULL_SPEED) + 10 * Math.log10(share + 1e-6);
/** m/s between a tyre and the ground that is no slipping yet: a tyre always gives way a little. */
const CREEP = 0.12;
export const slipDb = (speed: number): number =>
  FLOOR.slip + 6 * Math.log2(Math.max(speed - CREEP, 1e-3));

/** The robot of the opponent is on the other side of the field. */
export const OTHER_ROBOT_DB = -8;
/** Two players hear both of their robots. Together they are as loud as the one of a player alone. */
export const SHARED_DB = -3;
export const CROWD_DB = -39;
/** After a finished tree and at the end the spectators get louder for a moment. */
export const CHEER_DB = 7;

/** dB that a blow is quieter for each octave that slow motion takes it down: it gets longer instead. */
export const TAPE_DB = 3;

/** What the hall gives back, compared with what goes in. */
export const HALL_DB = -15;
/** And how much less of the motors goes in. */
export const ROBOTS_IN_HALL_DB = -8;
