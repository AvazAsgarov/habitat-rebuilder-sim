/** How people stand and sit in the hall. Metres and radians, for somebody of 1.72 m. */
import type { Vec3 } from '../../../shared/math';
import type { Pose } from './figure';

/** Height of the ankle in a shoe. */
const ANKLE = 0.085;
/** Heights of a bench and of a table. */
export const SEAT = 0.44;
export const TABLE = 0.74;

const feet = (left: readonly [number, number], right: readonly [number, number]): Pose['feet'] => [
  [left[0], ANKLE, left[1]],
  [right[0], ANKLE, right[1]],
];
const both = ([x, y, z]: Vec3): readonly [Vec3, Vec3] => [
  [x, y, z],
  [-x, y, z],
];
const OUT = both([0.6, 0, -1]);

const standing = { hips: [0, 0.93, 0], lean: 0.02, nod: 0.16 } as const;
const seated = { hips: [0, SEAT + 0.105, 0], lean: 0.08, nod: 0.12 } as const;
const SITTING = feet([0.11, 0.42], [-0.12, 0.4]);

export const POSES = {
  /** Arms hang down. */
  waits: {
    ...standing,
    feet: feet([0.115, 0], [-0.12, 0.03]),
    hands: [
      [0.235, 0.83, 0.05],
      [-0.235, 0.83, 0.07],
    ],
    elbows: OUT,
  },
  folds: {
    ...standing,
    lean: -0.02,
    feet: feet([0.13, 0.02], [-0.12, -0.03]),
    hands: [
      [-0.07, 1.2, 0.17],
      [0.06, 1.14, 0.14],
    ],
    elbows: both([1, -0.55, 0.15]),
  },
  /** Both hands in the pockets, the weight on one leg. */
  rests: {
    ...standing,
    hips: [0.02, 0.925, 0],
    feet: feet([0.09, 0], [-0.17, 0.07]),
    hands: both([0.18, 0.9, 0.07]),
    elbows: both([0.35, 0, -1]),
  },
  /** Films the match. */
  films: {
    ...standing,
    feet: feet([0.12, 0.04], [-0.11, -0.02]),
    hands: [
      [0.045, 1.38, 0.33],
      [-0.1, 1.17, 0.19],
    ],
    elbows: both([0.7, -1, -0.1]),
    nod: 0.08,
    holds: { at: [0.035, 1.47, 0.36], half: [0.036, 0.075, 0.006], tip: 0.1 },
  },
  sits: {
    ...seated,
    feet: SITTING,
    hands: both([0.1, 0.62, 0.32]),
    elbows: both([0.8, -0.3, -0.6]),
  },
  /** The elbows on the knees. */
  sitsForward: {
    ...seated,
    lean: 0.5,
    feet: feet([0.15, 0.36], [-0.15, 0.38]),
    hands: [
      [0.035, 0.68, 0.5],
      [-0.035, 0.66, 0.5],
    ],
    elbows: both([0.9, -0.6, 0]),
    nod: -0.25,
  },
  /** On the floor, the arms around the knees. */
  sitsLow: {
    hips: [0, 0.105, 0],
    lean: 0.22,
    feet: feet([0.1, 0.5], [-0.11, 0.46]),
    hands: [
      [-0.05, 0.36, 0.5],
      [0.05, 0.33, 0.49],
    ],
    elbows: both([1, -0.2, 0]),
    nod: 0.02,
  },
  /** At a table, with a computer. */
  types: {
    ...seated,
    lean: 0.16,
    feet: feet([0.12, 0.36], [-0.1, 0.42]),
    hands: both([0.1, TABLE + 0.045, 0.4]),
    elbows: both([0.8, -0.8, -0.2]),
    nod: 0.3,
  },
  /** Over a table, with both hands at work. */
  mends: {
    hips: [0, 0.91, -0.04],
    lean: 0.42,
    feet: feet([0.13, -0.03], [-0.13, 0.08]),
    hands: [
      [0.15, TABLE + 0.16, 0.46],
      [-0.12, TABLE + 0.12, 0.42],
    ],
    elbows: both([0.9, -0.2, -0.5]),
    nod: 0.34,
  },
  /** Holds the control pad of a robot. */
  drives: {
    ...standing,
    lean: 0.06,
    nod: 0.3,
    feet: feet([0.14, 0.02], [-0.14, -0.03]),
    hands: both([0.075, 1.08, 0.27]),
    elbows: both([0.75, -1, -0.3]),
    holds: { at: [0, 1.1, 0.35], half: [0.078, 0.02, 0.045], tip: 0.35 },
  },
} as const satisfies Record<string, Pose>;

export type PoseId = keyof typeof POSES;

/** Whoever sits there needs no seat. */
export const isOnFloor = (pose: PoseId): boolean => POSES[pose].hips[1] < 0.3;

/** Who has free hands can lift them for a finished tree: up to this angle. */
export const CHEER: Partial<Record<PoseId, number>> = {
  waits: 2.75,
  rests: 2.5,
  sits: 2.2,
  sitsForward: 1.9,
  sitsLow: 2.1,
};
