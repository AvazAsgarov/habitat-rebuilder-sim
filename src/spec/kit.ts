/** Parts of the REV DUO FTC Starter Kit V3.1. Sources: docs/robots/rev-kit.md. */
import { degrees, inches } from './units';

/** Speed and torque at the shaft that drives the mechanism. */
export interface MotorSpec {
  /** rad/s without load */
  readonly freeSpeed: number;
  /** N.m */
  readonly stallTorque: number;
  /** A */
  readonly stallCurrent: number;
}

const rpm = (value: number): number => (value * 2 * Math.PI) / 60;

const HD_HEX: MotorSpec = { freeSpeed: rpm(6000), stallTorque: 0.105, stallCurrent: 8.5 };
const CORE_HEX: MotorSpec = { freeSpeed: rpm(125), stallTorque: 3.2, stallCurrent: 4.4 };

/** Turning mass of the rotor inside an HD Hex motor, kg.m2 (estimate). */
const HD_HEX_ROTOR = 5e-6;

/** Gears rub: only this share of the force comes through. All three shares are estimates. */
const geared = (motor: MotorSpec, ratio: number, efficiency: number): MotorSpec => ({
  freeSpeed: motor.freeSpeed / ratio,
  stallTorque: motor.stallTorque * ratio * efficiency,
  stallCurrent: motor.stallCurrent,
});

const DRIVE_RATIO = 18.93;
/** One HD Hex motor behind the 4:1 and 5:1 cartridges; it drives both wheels of one side. */
export const DRIVE_MOTOR = geared(HD_HEX, DRIVE_RATIO, 0.86);
/**
 * What this rotor adds to the turning mass of the wheels of a side, kg.m2. Behind the gears it counts
 * with the square of the ratio, and that makes it heavier to turn than the wheels themselves.
 */
export const DRIVE_ROTOR = HD_HEX_ROTOR * DRIVE_RATIO ** 2;
/** Teeth of the small gear on the motor of an arm or a lift, and of the large one that it turns. */
export const ARM_GEARS = { small: 45, large: 125 } as const;
/** Core Hex motor with these two gears. */
export const ARM_MOTOR = geared(CORE_HEX, ARM_GEARS.large / ARM_GEARS.small, 0.9);
/** HD Hex motor behind 3:1, 4:1 and 5:1 cartridges (54.83) and the same two gears. */
export const LIFT_MOTOR = geared(HD_HEX, (54.83 * ARM_GEARS.large) / ARM_GEARS.small, 0.8);
/**
 * Core Hex motor on two rollers that a pair of gears turns against each other; per roller. Its full
 * strength would press more than 100 N against a jammed piece, so the program limits its current to a
 * few percent: 8 N at the edge of a roller.
 */
export const ROLLER_MOTOR: MotorSpec = {
  freeSpeed: CORE_HEX.freeSpeed,
  stallTorque: 0.1,
  stallCurrent: (CORE_HEX.stallCurrent * 0.1) / CORE_HEX.stallTorque,
};
/** 1 in soft grip wheel, several of them in a row make a roller. */
export const ROLLER_RADIUS = 0.0127;
/** Smart Robot Servo on the Control Hub's 5 V. */
export const SERVO = { speed: degrees(60) / 0.165, stallTorque: 1.1 } as const;

/** Width and height of the aluminium bars of a frame. */
export const EXTRUSION = 0.015;

/** Both wheels are 90 mm; the omni wheel's rollers let it slide sideways. */
export const WHEEL = {
  radius: 0.045,
  grip: { width: 0.025, mass: 0.088 },
  omni: { width: 0.015, mass: 0.0655 },
} as const;
/** Largest starting size, a cube. */
export const START_CUBE = inches(20);
