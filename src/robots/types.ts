/**
 * A robot is data: parts, joints and ready positions. The physics builds any robot described this
 * way; how it looks lives in src/render/robots.
 *
 * Robot frame: x forward, y up, z to the robot's right. The origin is on the floor in the middle
 * between the wheels. All positions are given with every joint at zero.
 */
import type { Quat, Vec3 } from '../shared/math';
import type { MotorSpec } from '../spec/kit';
import type { Material } from '../spec/materials';

export type Shape =
  | { readonly type: 'box'; readonly size: Vec3 }
  /** The cylinder's own axis is y; use `rotation` to turn it. */
  | { readonly type: 'cylinder'; readonly radius: number; readonly length: number };

export interface Collider {
  readonly shape: Shape;
  /** Centre of the shape, measured from the part's origin. */
  readonly at: Vec3;
  readonly rotation?: Quat;
  readonly material: Material;
}

export interface Part {
  readonly id: string;
  /** Only the drivetrain can cross the border; only the mechanism can hold pieces. */
  readonly role: 'drivetrain' | 'mechanism';
  readonly mass: number;
  /** Origin of the part in the robot frame. */
  readonly at: Vec3;
  /** Centre of mass from the part's origin; computed from the colliders when missing. */
  readonly centerOfMass?: Vec3;
  readonly colliders: readonly Collider[];
}

export interface Wheel {
  readonly id: string;
  /** An omni wheel drives like a grip wheel, but its rollers let it slide sideways. */
  readonly type: 'grip' | 'omni';
  readonly side: 'left' | 'right';
  /** Centre of the wheel in the robot frame; it turns about z. */
  readonly at: Vec3;
  readonly radius: number;
  readonly width: number;
  readonly mass: number;
}

export interface MotorDrive {
  readonly type: 'motor';
  readonly motor: MotorSpec;
}
export interface ServoDrive {
  readonly type: 'servo';
  /** N.m for a hinge, N for a slider. */
  readonly strength: number;
}

export interface Joint {
  readonly id: string;
  readonly type: 'hinge' | 'slider';
  readonly parent: string;
  readonly child: string;
  readonly anchor: Vec3;
  /** Hinge: positive turns counter-clockwise about this axis. Slider: positive moves along it. */
  readonly axis: Vec3;
  readonly min: number;
  readonly max: number;
  readonly drive: MotorDrive | ServoDrive;
  /** Fastest commanded speed, rad/s or m/s. */
  readonly speed: number;
  /** Follows another joint: target = -(that joint's angle) + own target. Keeps a claw level. */
  readonly levels?: string;
}

export const POSES = [
  'start',
  'pickup-block',
  'pickup-cone',
  'carry',
  'place-1',
  'place-2',
  'place-cone',
] as const;
export type PoseName = (typeof POSES)[number];

export interface Pose {
  /** Joint targets; joints that are not listed keep their target. */
  readonly joints: Readonly<Record<string, number>>;
  /** Opening of each jaw when the claw is open in this pose. */
  readonly open: number;
}

export interface Gripper {
  /** Slider joints that close together. */
  readonly joints: readonly string[];
  readonly closed: number;
  /** Middle between the pads in the claw part's frame: the point the driver aims with. */
  readonly part: string;
  readonly toolPoint: Vec3;
}

export interface RobotDefinition {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly strengths: readonly string[];
  readonly weaknesses: readonly string[];
  readonly motors: number;
  readonly servos: number;
  /** Pieces it can carry in one trip. */
  readonly capacity: number;
  /** The first part is the frame that carries the wheels. */
  readonly parts: readonly Part[];
  readonly wheels: readonly Wheel[];
  /** One motor per side drives all wheels of that side. */
  readonly driveMotor: MotorSpec;
  readonly joints: readonly Joint[];
  readonly gripper: Gripper;
  readonly poses: Readonly<Record<PoseName, Pose>>;
}
