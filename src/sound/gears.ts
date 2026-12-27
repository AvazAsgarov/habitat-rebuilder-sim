/**
 * The gears between a motor and what it moves. A motor sings because its teeth meet: a gear with 55
 * teeth that turns 20 times a second makes a tone of 1100 Hz. So a tone here is a number of teeth and
 * how fast they come round, and it follows the real speed by itself.
 *
 * Sources: docs/robots/rev-kit.md, and the chapter on sound in docs/design/simulator-design.md, which
 * also says what is worked out and what is guessed.
 */
import type { Joint } from '../robots/types';
import { ARM_GEARS, ARM_MOTOR, SERVO } from '../spec/kit';

/** One pair of gears, or one stage of a planetary gearbox. */
export interface Mesh {
  /** How often the part that carries the teeth turns while the robot's part turns once. */
  readonly turns: number;
  /** Teeth that meet in each of these turns. */
  readonly teeth: number;
  readonly gain: number;
  /**
   * Nothing runs quite round. The tone gets louder and softer with every turn, and that puts weaker
   * tones beside it. Three planets in a gearbox do it three times a turn. From 0 to 1.
   */
  readonly uneven: number;
}

export interface GearTrain {
  readonly meshes: readonly Mesh[];
  /** Turns a second of the moved part at which it is as loud as it gets. */
  readonly full: number;
  /**
   * How strong it is at that speed under full load, in dB. In the finished sound it is about 7 dB
   * more, because its tones wake the frame and lie where the ear is keen.
   */
  readonly level: number;
  /** How much rushing and grinding is in it, from 0 to 1. */
  readonly rough: number;
  /** Hz. How high its brightest part reaches at full speed. */
  readonly bright: number;
}

/**
 * The gears of REV's planetary cartridges are 84:29, 76:21 and 68:13. All three fit one ring with 55
 * teeth. The ring stands still, so 55 teeth meet in every turn of the cage with the planets.
 */
const RING = 55;
const STAGE = { three: 84 / 29, four: 76 / 21, five: 68 / 13 } as const;
/** The large gear of the arm and the lift, on the small one of the motor. */
const LARGE = { teeth: ARM_GEARS.large, ratio: ARM_GEARS.large / ARM_GEARS.small } as const;
const CHAIN_LINKS = 12;

/** Motor, 5:1, 4:1, wheel: the order in REV's building guide. */
export const DRIVE_TRAIN: GearTrain = {
  meshes: [
    { turns: STAGE.four, teeth: RING, gain: 1, uneven: 0.6 },
    { turns: 1, teeth: RING, gain: 0.6, uneven: 0.45 },
    { turns: 1, teeth: CHAIN_LINKS, gain: 0.5, uneven: 0.7 },
  ],
  full: 5.3,
  level: -28,
  rough: 0.45,
  bright: 5200,
};

/** Motor, 5:1, 4:1, 3:1, and the large gear. */
const LIFT_TRAIN: GearTrain = {
  meshes: [
    { turns: LARGE.ratio * STAGE.three * STAGE.four, teeth: RING, gain: 1, uneven: 0.6 },
    { turns: LARGE.ratio * STAGE.three, teeth: RING, gain: 0.75, uneven: 0.45 },
    { turns: 1, teeth: LARGE.teeth, gain: 0.45, uneven: 0.3 },
  ],
  full: 0.28,
  level: -30,
  rough: 0.35,
  bright: 3600,
};

/**
 * The Core Hex motor turns 72 times as fast as its shaft, through plain gears in a flat box. Nobody
 * says how many teeth they have: 12 on the motor and 14 on the next shaft are a guess.
 */
const CORE = { ratio: 72, first: 12, next: 14, step: 4.3 } as const;
const ARM_TRAIN: GearTrain = {
  meshes: [
    { turns: LARGE.ratio * CORE.ratio, teeth: CORE.first, gain: 0.8, uneven: 0.8 },
    { turns: (LARGE.ratio * CORE.ratio) / CORE.step, teeth: CORE.next, gain: 0.9, uneven: 0.7 },
    { turns: 1, teeth: LARGE.teeth, gain: 0.5, uneven: 0.3 },
  ],
  full: 0.28,
  level: -27,
  rough: 0.65,
  bright: 3000,
};

/** The same motor without the large gear. Its two gears and the chains to the rollers rattle along. */
export const ROLLER_TRAIN: GearTrain = {
  meshes: [
    { turns: CORE.ratio, teeth: CORE.first, gain: 0.7, uneven: 0.8 },
    { turns: CORE.ratio / CORE.step, teeth: CORE.next, gain: 0.8, uneven: 0.7 },
    { turns: 1, teeth: 45, gain: 0.6, uneven: 0.4 },
  ],
  full: 1.6,
  level: -30,
  rough: 0.7,
  bright: 3800,
};

/**
 * A servo is a tiny fast motor behind small gears of brass: about 280 turns inside for one outside
 * (a guess). That makes the high "zip".
 */
const INSIDE = 280;
export const SERVO_TRAIN: GearTrain = {
  meshes: [
    { turns: INSIDE, teeth: 9, gain: 0.75, uneven: 0.7 },
    { turns: INSIDE / 6, teeth: 11, gain: 0.8, uneven: 0.8 },
  ],
  full: SERVO.speed / (2 * Math.PI),
  level: -26,
  rough: 0.8,
  bright: 7000,
};

/** What moves a joint with a motor: the arm, or the lift. */
export const leverTrain = ({ drive }: Joint): GearTrain =>
  drive.type === 'motor' && drive.motor === ARM_MOTOR ? ARM_TRAIN : LIFT_TRAIN;
