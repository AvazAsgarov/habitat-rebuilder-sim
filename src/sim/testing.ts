/** Helpers for the physics tests: pieces, worlds, and a pilot who only uses robot commands. */
import {
  clamp,
  headingOf,
  IDENTITY,
  rotate,
  wrapAngle,
  type Quat,
  type Vec2,
} from '../shared/math';
import type { PoseName } from '../robots/types';
import type { Team } from '../spec/field';
import { pieceHeight, type PieceKind } from '../spec/pieces';
import { IDLE, type BodyRef, type PieceStart, type RobotCommand, type RobotState } from './types';
import { PhysicsWorld } from './world';

export const ROBOT = 'class-bot-plus';

/** A piece standing on something, `above` metres over the mat. */
export const standing = (kind: PieceKind, x: number, z: number, above = 0): PieceStart => ({
  kind,
  position: [x, above + pieceHeight(kind) / 2, z],
  rotation: IDENTITY,
});

export const lying = (kind: PieceKind, x: number, z: number, height: number): PieceStart => ({
  kind,
  position: [x, height, z],
  rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2] as Quat,
});

export const run = (world: PhysicsWorld, seconds: number, command?: RobotCommand): void => {
  for (let i = 0; i < Math.round(seconds * world.rate); i++) {
    world.step(command ? { blue: command } : {});
  }
};

export const touches = (world: PhysicsWorld, one: BodyRef, other: BodyRef): boolean =>
  world
    .observe()
    .contacts.some(({ a, b }) => (a === one && b === other) || (a === other && b === one));

/** Drives a robot the way a careful student would: look, turn, drive, stop. */
export class Pilot {
  grip = false;
  private pose: PoseName | null = null;

  constructor(
    readonly world: PhysicsWorld,
    readonly team: Team = 'blue',
    /** Called after every step, to watch something all the time. */
    private readonly watch: () => void = () => {},
  ) {}

  get robot(): RobotState {
    return this.world.observe().robots.find((robot) => robot.team === this.team)!;
  }

  step(forward = 0, turn = 0): void {
    const { grip, pose } = this;
    this.pose = null;
    this.world.step({ [this.team]: { ...IDLE, forward, turn, grip, pose } });
    this.watch();
  }

  drive(seconds: number, forward: number, turn = 0): void {
    for (let i = 0; i < seconds * this.world.rate; i++) this.step(forward, turn);
  }

  wait(seconds: number): void {
    this.drive(seconds, 0);
  }

  /** Asks for a ready position and waits until the arm is there. */
  goTo(pose: PoseName, seconds = 1.3): void {
    this.pose = pose;
    this.wait(seconds);
  }

  setGrip(closed: boolean): void {
    this.grip = closed;
    this.wait(0.6);
  }

  /** Turns until the robot looks at a spot, which moves in its view while it turns. */
  face(spot: Vec2): void {
    this.turn(() => this.bearing(spot));
  }

  turnTo(heading: number): void {
    this.turn(() => heading);
  }

  private turn(heading: () => number): void {
    this.until(6, () => {
      const error = wrapAngle(heading() - headingOf(this.robot.rotation));
      // Four grip wheels only begin to slide sideways, and so to turn, at a third of full power.
      const turn = Math.sign(error) * clamp(0.37 + 0.6 * Math.abs(error), 0, 0.8);
      return Math.abs(error) < 0.003 ? null : [0, turn];
    });
    this.wait(0.2);
  }

  /** Drives until the claw is above a spot on the floor, and corrects its direction on the way. */
  reach(spot: Vec2): void {
    const { position, toolPoint } = this.robot;
    this.approach(spot, Math.hypot(toolPoint[0] - position[0], toolPoint[2] - position[2]));
  }

  /** Drives until the middle of the robot is over a spot on the floor. */
  park(spot: Vec2): void {
    this.approach(spot, 0);
  }

  /** Fetches a piece: claw above it, down, grip, up. */
  pick(id: number): void {
    const { kind, position } = this.world.observe().pieces[id]!;
    this.reach([position[0], position[2]]);
    this.goTo(kind === 'block' ? 'pickup-block' : 'pickup-cone');
    this.setGrip(true);
    this.goTo('carry');
  }

  /** Sets a piece down in a container in front of the robot, and backs off. */
  place(spot: Vec2, pose: PoseName): void {
    this.reach(spot);
    this.goTo(pose);
    this.setGrip(false);
    this.goTo('carry');
    this.drive(0.8, -0.4);
    this.wait(0.3);
  }

  private approach(spot: Vec2, ahead: number): void {
    for (const stopBefore of [0.15, 0]) {
      this.face(spot);
      this.until(6, () => {
        const { position, rotation, velocity } = this.robot;
        const [x, , z] = rotate(rotation, [1, 0, 0]);
        const distance = (spot[0] - position[0]) * x + (spot[1] - position[2]) * z;
        const missing = distance - ahead - stopBefore;
        if (Math.abs(missing) < 0.001 && Math.hypot(...velocity) < 0.01) return null;
        return [clamp(1.6 * missing, -0.5, 0.5), 0];
      });
    }
    this.wait(0.2);
  }

  private bearing([x, z]: Vec2): number {
    const { position } = this.robot;
    return Math.atan2(-(z - position[2]), x - position[0]);
  }

  /** Steps with the powers from `next` until it returns null or the time is over. */
  private until(seconds: number, next: () => readonly [number, number] | null): void {
    for (let i = 0; i < seconds * this.world.rate; i++) {
      const powers = next();
      if (!powers) return;
      this.step(...powers);
    }
  }
}
