/** What goes into the physical world and what can be seen of it. No engine types leak out of here. */
import type { Quat, Vec2, Vec3 } from '../shared/math';
import type { PoseName } from '../robots/types';
import type { StartPose, Team } from '../spec/field';
import type { PieceKind } from '../spec/pieces';

/** The one command that drives a robot, whoever sends it: keyboard, bot, gamepad or student code. */
export interface RobotCommand {
  /** -1 (full speed back) to 1 (full speed ahead). */
  readonly forward: number;
  /** -1 (right) to 1 (left). */
  readonly turn: number;
  /** Ask once for a ready position; null leaves the arm where it is. */
  readonly pose: PoseName | null;
  /** Hand control per joint, -1 to 1 of its speed. */
  readonly jog: Readonly<Record<string, number>>;
  /** True closes the claw, false opens it. */
  readonly grip: boolean;
}

/** Physics steps per second, as long as nobody asks for another number. */
export const RATE = 120;

export const IDLE: RobotCommand = { forward: 0, turn: 0, pose: null, jog: {}, grip: false };

export interface PieceStart {
  readonly kind: PieceKind;
  readonly position: Vec3;
  readonly rotation: Quat;
}

export interface RobotStart {
  readonly team: Team;
  readonly robotId: string;
  readonly pose: StartPose;
  /** The ready position of its arm, folded when missing. The hand is open. */
  readonly arm?: PoseName;
  /** What it does before the clock starts, so that a match can begin in the middle. */
  readonly before?: readonly Preparation[];
}

/** One order that lasts for some seconds. */
export interface Preparation {
  readonly command: RobotCommand;
  readonly seconds: number;
}

export interface WorldSetup {
  readonly pieces: readonly PieceStart[];
  readonly robots: readonly RobotStart[];
  /** Hard hits break something on a robot, until a rescue repairs it. */
  readonly breakdowns?: boolean;
}

/** Names of the things that can touch each other. */
export type BodyRef =
  | `piece:${number}`
  | `container:${Team}:${number}:${'wall' | 'floor'}`
  | `robot:${Team}:${'drivetrain' | 'mechanism'}`
  | 'mat'
  | 'bumper'
  | 'perimeter';

export interface ContactPair {
  readonly a: BodyRef;
  readonly b: BodyRef;
}

export interface PieceState {
  /** Index in WorldSetup.pieces. */
  readonly id: number;
  readonly kind: PieceKind;
  /** Middle of the piece: half its height above its base, on its axis. */
  readonly position: Vec3;
  readonly rotation: Quat;
  /** m/s and rad/s, sizes only. */
  readonly speed: number;
  readonly spin: number;
}

/** What the drive motors are ordered to do, each from -1 to 1 like in a command. */
export interface DriveOrder {
  readonly forward: number;
  readonly turn: number;
}

export interface JointState {
  readonly position: number;
  readonly target: number;
  /** Metres or radians per second. */
  readonly speed: number;
}

/** Each wheel has a chain of its own to the motor of its side. */
export type Chain = `${'left' | 'right'}-${'front' | 'rear'}-chain`;

/** A chain that jumped off, or a hand whose servo lost its teeth. */
export type Breakable = Chain | 'hand';

/** What hard hits did to a robot. */
export interface Damage {
  /** Since the start. One that breaks something counts as well. */
  readonly hardHits: number;
  /** Seconds since the last one began, or null. */
  readonly hitAgo: number | null;
  /** What does not work now. */
  readonly broken: readonly Breakable[];
  /** Everything that broke since the start, also what a rescue repaired. */
  readonly worn: readonly Breakable[];
}

export interface RobotState {
  readonly team: Team;
  readonly robotId: string;
  /** Origin of the robot frame: on the floor under the middle of the robot when it stands flat. */
  readonly position: Vec3;
  readonly rotation: Quat;
  readonly velocity: Vec3;
  /** Turning speed about the vertical, rad/s, positive to the left. */
  readonly yawRate: number;
  /** Both are 0 without a command, during a rescue and after the match: the wheels brake. */
  readonly drive: DriveOrder;
  readonly joints: Readonly<Record<string, JointState>>;
  readonly gripClosed: boolean;
  /** Corners of the drivetrain, wheels included, seen from above. */
  readonly footprint: readonly Vec2[];
  /** The middle of each wheel, seen from above: there it stands on the ground. */
  readonly wheels: readonly Vec2[];
  /** Point between the pads. */
  readonly toolPoint: Vec3;
  /** Where the claw will come down, at the height of the robot's wheels. */
  readonly landing: Vec3;
  /** Battery current now, in ampere. */
  readonly current: number;
  /** Seconds until a requested rescue is done, or null. */
  readonly rescueIn: number | null;
  /** Null in a world without breakdowns. */
  readonly damage: Damage | null;
}

export interface WorldState {
  /** Physics steps since the start. */
  readonly tick: number;
  readonly time: number;
  readonly pieces: readonly PieceState[];
  readonly robots: readonly RobotState[];
  /** Pairs that really touch (surfaces closer than 0.2 mm). Each pair appears once. */
  readonly contacts: readonly ContactPair[];
}

/** Positions for drawing. How the numbers of a body lie: `frame.ts`. */
export interface SceneFrame {
  /** In the order of WorldSetup.pieces. Same point as PieceState.position. */
  readonly pieces: Float32Array;
  /** In the order of WorldSetup.robots: first the parts, then the wheels, as listed in the definition. */
  readonly robots: readonly Float32Array[];
  /**
   * Six numbers for each piece, in metres and as seen from the piece. The first three are the place on
   * its surface where a robot presses hardest. The others say how the foam gives way there: they point
   * into the foam, and their length is the depth. Zeros mean no dent. Missing while no piece has one.
   */
  dents?: Float32Array;
}

/** An opaque saved moment. It stays valid only for the world that made it. */
export interface SavedWorld {
  readonly tick: number;
  release(): void;
}

export interface World {
  readonly setup: WorldSetup;
  /** Physics steps per second. */
  readonly rate: number;
  /** Advances one step. Robots without a command brake; an arm still finishes its movement. */
  step(commands: Partial<Record<Team, RobotCommand>>): void;
  observe(): WorldState;
  /** Writes the current positions into `into` when given, to avoid garbage. */
  frame(into?: SceneFrame): SceneFrame;
  /** The team lifts its robot free. It stands again after five seconds. Ignored while one is running. */
  rescue(team: Team): void;
  /** The match is over: every robot stops, holds what it holds and takes no more commands. */
  switchOff(): void;
  save(): SavedWorld;
  restore(saved: SavedWorld): void;
  dispose(): void;
}
