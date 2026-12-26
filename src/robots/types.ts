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
  /**
   * Rough shapes around chains, gears, motors and servos, so that nothing passes through them. Their
   * weight is part of `mass`, but they do not count for the balance of the part.
   */
  readonly covers?: readonly Collider[];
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
  /** Largest torque or force in the negative direction, N.m or N. Without it: all it has. */
  readonly push?: number;
}
export interface ServoDrive {
  readonly type: 'servo';
  /** N.m for a hinge, N for a slider. */
  readonly strength: number;
}
/** A bar that moves a part along with another joint. It has no motor, but it bends a little. */
export interface LinkDrive {
  readonly type: 'link';
  /** Torque that bends it by a radian, N.m. */
  readonly stiffness: number;
}

interface AnyJoint {
  readonly id: string;
  readonly type: 'hinge' | 'slider';
  readonly parent: string;
  readonly child: string;
  readonly anchor: Vec3;
  /** Hinge: positive turns counter-clockwise about this axis. Slider: positive moves along it. */
  readonly axis: Vec3;
  readonly min: number;
  readonly max: number;
  /** Moves with another joint: target = ratio x that joint's angle + own target. */
  readonly follows?: Following;
}

/** A joint with a motor or a servo of its own. */
export interface PoweredJoint extends AnyJoint {
  readonly drive: MotorDrive | ServoDrive;
  /** Fastest commanded speed, rad/s or m/s. */
  readonly speed: number;
}
export interface LinkJoint extends AnyJoint {
  readonly drive: LinkDrive;
}
export type Joint = PoweredJoint | LinkJoint;
export const isPowered = (joint: Joint): joint is PoweredJoint => joint.drive.type !== 'link';

export interface Following {
  readonly joint: string;
  /** -1 undoes the turn of the other joint and so keeps a claw level; 1 turns along with it. */
  readonly ratio: 1 | -1;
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
/** The ready positions a driver can ask for, one number key each. */
export type ReadyPose = Exclude<PoseName, 'start'>;

export interface Pose {
  /** Joint targets; joints that are not listed keep their target. */
  readonly joints: Readonly<Record<string, number>>;
  /** Opening of each jaw when the claw is open in this pose. */
  readonly open: number;
  /** Rollers that turn in this pose as long as the claw is closed, as a share of their speed. */
  readonly rolls?: Readonly<Record<string, number>>;
}

export interface Gripper {
  /** Slider joints that close together. */
  readonly joints: readonly string[];
  readonly closed: number;
  /** Middle between the pads in the claw part's frame: the point the driver aims with. */
  readonly part: string;
  readonly toolPoint: Vec3;
  /** A rubber band closes the fingers and the servo opens them. Without it the servo does both. */
  readonly closedByBand?: boolean;
}

/** What a key does, in full and in the few words that fit into the match display. */
export interface KeyText {
  readonly text: string;
  readonly brief: string;
}

/** One pair of keys that moves joints by hand, all of them in the same direction. */
export interface HandControl extends KeyText {
  readonly joints: readonly string[];
}

/** The same keys work for every robot; what they are good for differs. */
export interface RobotKeys {
  readonly ready: Readonly<Record<ReadyPose, string>>;
  readonly grip: KeyText;
  /** First the arm (E and Q), then what else the hardest level moves by hand (R and F). */
  readonly hand: readonly [arm: HandControl, other?: HandControl];
}

/** One stop on the way to a finished tree: where the claw goes, and what the driver presses there. */
export interface TreeStep {
  readonly over: 'block' | 'cone' | 'container';
  readonly press: readonly (ReadyPose | 'grip')[];
  readonly text: string;
  /**
   * With a whole load for this stop the driver holds the slow key over the bumper. Faster than that,
   * it can tip out of the claw.
   */
  readonly slowOverBumper?: true;
}

export interface RobotDefinition {
  readonly id: string;
  readonly name: string;
  /** What the driver sees at the front, in one short sentence. */
  readonly summary: string;
  /** What speaks against it, short and honest. A team reads this before it chooses. */
  readonly catch: string;
  /** No official text says that a robot may. See reading 9 in docs/competition. */
  readonly stacksInNursery: boolean;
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
  readonly keys: RobotKeys;
  /** How this robot builds one tree. It starts with an open claw, raised to carry. */
  readonly recipe: readonly TreeStep[];
}
