/** Parts of the REV DUO FTC Starter Kit V3.1. Sources: docs/robots/rev-kit.md. */
import { degrees } from './units';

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

const geared = (motor: MotorSpec, ratio: number, efficiency: number): MotorSpec => ({
  freeSpeed: motor.freeSpeed / ratio,
  stallTorque: motor.stallTorque * ratio * efficiency,
  stallCurrent: motor.stallCurrent,
});

/** One HD Hex motor behind the 4:1 and 5:1 cartridges; it drives both wheels of one side. */
export const DRIVE_MOTOR = geared(HD_HEX, 18.93, 0.86);
/** Core Hex motor with 45T to 125T gears. */
export const ARM_MOTOR = geared(CORE_HEX, 125 / 45, 0.9);
/** Smart Robot Servo on the Control Hub's 5 V. */
export const SERVO = { speed: degrees(60) / 0.165, stallTorque: 1.1, range: degrees(270) } as const;

/** Both wheels are 90 mm; the omni wheel's rollers let it slide sideways. */
export const WHEEL = {
  radius: 0.045,
  grip: { width: 0.025, mass: 0.088 },
  omni: { width: 0.015, mass: 0.0655 },
} as const;
/** The battery's fuse. */
export const FUSE_CURRENT = 20;
/** Largest starting size, a cube. */
export const START_CUBE = 20 * 0.0254;
