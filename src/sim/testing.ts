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
import { landingPoint } from '../robots/placing';
import type { PoseName, RobotDefinition, TreeStep } from '../robots/types';
import type { StartPose, Team } from '../spec/field';
import { pieceHeight, type PieceKind } from '../spec/pieces';
import { robotOf } from './robot-of';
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
    return robotOf(this.world.observe(), this.team);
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
      // Below 0.06 the motors cannot overcome friction.
      const turn = Math.sign(error) * clamp(0.08 + 0.4 * Math.abs(error), 0, 0.5);
      return Math.abs(error) < 0.003 ? null : [0, turn];
    });
    this.wait(0.2);
  }

  /** Drives until the claw would come down on a spot, and corrects its direction on the way. */
  reach(spot: Vec2): void {
    const { position, landing } = this.robot;
    this.approach(spot, Math.hypot(landing[0] - position[0], landing[2] - position[2]));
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

  /** One step of a robot's recipe for a tree: the claw over the spot, then the keys. */
  follow({ over, press }: TreeStep, spot: Vec2): void {
    this.reach(spot);
    for (const key of press) {
      if (key === 'grip') this.setGrip(!this.grip);
      else this.goTo(key);
    }
    if (over !== 'container') return;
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
        const speed = velocity[0] * x + velocity[2] * z;
        if (Math.abs(missing) < 0.0015 && Math.abs(speed) < 0.01) return null;
        // Stops pushing a little early, and never pushes less than friction needs.
        const error = missing - 0.06 * speed;
        return [Math.sign(error) * clamp(0.05 + 1.4 * Math.abs(error), 0, 0.5), 0];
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

/** What the robot does before its first way to the containers. */
const tripOf = ({ recipe }: RobotDefinition): readonly TreeStep[] =>
  recipe.slice(
    0,
    recipe.findIndex(({ over }) => over === 'container'),
  );

/** Room for one piece in front of the claw after the other. */
const LOAD_STEP = 0.16;

/** The pieces of one trip in a line in front of a robot, in the order in which it takes them. */
export function loadAhead(robot: RobotDefinition, { x, z, heading }: StartPose): PieceStart[] {
  return tripOf(robot).map(({ over }, i) => {
    const ahead = landingPoint(robot)[0] + 0.03 + i * LOAD_STEP;
    const [px, pz] = [x + ahead * Math.cos(heading), z - ahead * Math.sin(heading)];
    return standing(over as PieceKind, px, pz);
  });
}

/** Takes the pieces of `loadAhead`, aiming `miss` metres beside the middle of each. */
export function collect(pilot: Pilot, robot: RobotDefinition, miss: Vec2 = [0, 0]): void {
  pilot.goTo('carry');
  tripOf(robot).forEach((step, id) => {
    const [x, , z] = pilot.world.observe().pieces[id]!.position;
    pilot.follow(step, [x + miss[0], z + miss[1]]);
  });
}

/**
 * The pieces of one tree, standing around a robot that is parked 94 cm before the container. The
 * cone waits on the other side than the tree, or a turning robot would run over it.
 */
export function treeAround([x, z]: Vec2, cone: 'left' | 'right' = 'right'): PieceStart[] {
  const side = cone === 'right' ? 1 : -1;
  return [
    standing('block', x, z + 0.49),
    standing('block', x - side * 0.35, z + 0.74),
    standing('cone', x + side * 0.4, z + 0.79),
  ];
}

/** Builds the pieces of `treeAround` into a tree in the container, by the robot's own recipe. */
export function buildTree(pilot: Pilot, robot: RobotDefinition, [x, z]: Vec2): void {
  pilot.goTo('carry');
  const waiting = { block: [0, 1], cone: [2] };
  for (const step of robot.recipe) {
    if (step.over === 'container') {
      pilot.park([x, z + 0.75]);
      pilot.follow(step, [x, z]);
    } else {
      const { position } = pilot.world.observe().pieces[waiting[step.over].shift()!]!;
      pilot.follow(step, [position[0], position[2]]);
    }
  }
}
