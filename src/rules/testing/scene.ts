/**
 * Builds a WorldState by hand, so that a rule test reads like a sentence:
 * `scene().block(1).inContainer('blue', 0).cone(2).on(1).state()`.
 *
 * Placing a piece also adds the contact it would have there.
 */
import {
  IDENTITY,
  add,
  fromAxisAngle,
  fromHeading,
  multiply,
  rotate,
  type Vec2,
  type Vec3,
} from '../../shared/math';
import {
  RATE,
  type BodyRef,
  type ContactPair,
  type Damage,
  type DriveOrder,
  type PieceState,
  type RobotState,
  type WorldState,
} from '../../sim/types';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, toWorld, type Team } from '../../spec/field';
import { pieceHeight, type PieceKind } from '../../spec/pieces';
import { degrees } from '../../spec/units';

export interface RobotOptions {
  /** Degrees; 90 looks at the containers. */
  readonly heading?: number;
  /** Degrees by which it leans to its side; 90 and more when it has fallen over. */
  readonly lean?: number;
  readonly velocity?: Vec3;
  /** Radians per second, positive to the left. */
  readonly yawRate?: number;
  /** What its driver orders, -1 to 1. Parked when left out. */
  readonly drive?: Partial<DriveOrder>;
  readonly rescueIn?: number | null;
  readonly gripClosed?: boolean;
  /** Joints of its arm and its hand that move, with their speed, m/s or rad/s. */
  readonly moving?: Readonly<Record<string, number>>;
  /** The middle of the hand, in world metres. Missing: before the robot. */
  readonly toolPoint?: Vec3;
  readonly damage?: Damage;
}

/** Its driver holds a key. The referee charges a robot that stands still for almost nothing. */
export const DRIVES: RobotOptions = { drive: { forward: 1 } };

/** Half the length and half the width of the test robot's drivetrain. */
export const ROBOT_HALF: Vec2 = [0.2, 0.2];
/** Where its wheels stand, counted from its middle: a little inside its outline. */
export const WHEEL_HALF: Vec2 = [0.14, 0.18];

type PieceChange = Partial<Pick<PieceState, 'position' | 'rotation' | 'speed'>>;

export class Scene {
  private readonly pieces = new Map<number, PieceState>();
  private readonly robots = new Map<Team, RobotState>();
  private contacts: ContactPair[] = [];

  block(id: number): Placer {
    return new Placer(this, id, 'block');
  }

  cone(id: number): Placer {
    return new Placer(this, id, 'cone');
  }

  /** Block, block and cone on top of each other. `shift` moves the tree along the container. */
  tree(ids: readonly [number, number, number], team: Team, index: number, shift = 0): this {
    const [first, second, cone] = ids;
    this.block(first).inContainer(team, index, shift);
    this.block(second).on(first);
    this.cone(cone).on(second);
    return this;
  }

  /** Places the robot in plan inches. */
  robot(team: Team, xIn: number, yIn: number, options: RobotOptions = {}): this {
    const { heading = 90, velocity = [0, 0, 0], yawRate = 0 } = options;
    const { rescueIn = null, gripClosed = false, damage = null, drive } = options;
    const [x, z] = toWorld(xIn, yIn);
    const rotation = multiply(
      fromHeading(degrees(heading)),
      fromAxisAngle([1, 0, 0], degrees(options.lean ?? 0)),
    );
    const corners = ([half, side]: Vec2): Vec2[] =>
      [
        [half, side],
        [half, -side],
        [-half, -side],
        [-half, side],
      ].map(([a, b]): Vec2 => {
        const offset = rotate(rotation, [a!, 0, b!]);
        return [x + offset[0], z + offset[2]];
      });
    this.robots.set(team, {
      team,
      robotId: 'class-bot-plus',
      position: [x, 0, z],
      rotation,
      velocity,
      yawRate,
      drive: { forward: 0, turn: 0, ...drive },
      joints: Object.fromEntries(
        Object.entries(options.moving ?? {}).map(([id, speed]) => [
          id,
          { position: 0, target: 0, speed },
        ]),
      ),
      gripClosed,
      footprint: corners(ROBOT_HALF),
      wheels: corners(WHEEL_HALF),
      toolPoint: options.toolPoint ?? add([x, 0.2, z], rotate(rotation, [0.32, 0, 0])),
      landing: add([x, 0, z], rotate(rotation, [0.32, 0, 0])),
      current: 0,
      rescueIn,
      damage,
    });
    return this;
  }

  touch(a: BodyRef, b: BodyRef): this {
    this.contacts.push({ a, b });
    return this;
  }

  /**
   * Closes the team's hand around a piece, wherever that piece is or stands. `above` is the height
   * of the hand over the middle of the piece.
   */
  grip(team: Team, id: number, above = -0.01): this {
    if (!this.robots.has(team)) this.robot(team, 70.5, 110);
    const [x, y, z] = this.piece(id).position;
    this.robots.set(team, {
      ...this.robots.get(team)!,
      gripClosed: true,
      toolPoint: [x, y + above, z],
    });
    return this.touch(`robot:${team}:mechanism`, `piece:${id}`);
  }

  /** Takes away every contact between the two. */
  part(a: BodyRef, b: BodyRef): this {
    this.contacts = this.contacts.filter(
      (pair) => !((pair.a === a && pair.b === b) || (pair.a === b && pair.b === a)),
    );
    return this;
  }

  put(id: number, kind: PieceKind, position: Vec3): this {
    this.pieces.set(id, { id, kind, position, rotation: IDENTITY, speed: 0, spin: 0 });
    return this;
  }

  /** Leans a piece over around the field's z axis, keeping its middle where it is. */
  tilt(id: number, angle: number): this {
    const { rotation } = this.piece(id);
    return this.change(id, {
      rotation: multiply(fromAxisAngle([0, 0, 1], degrees(angle)), rotation),
    });
  }

  move(id: number, by: Vec3): this {
    return this.change(id, { position: add(this.piece(id).position, by) });
  }

  speed(id: number, speed: number): this {
    return this.change(id, { speed });
  }

  piece(id: number): PieceState {
    const piece = this.pieces.get(id);
    if (!piece) throw new Error(`The scene has no piece ${id}`);
    return piece;
  }

  state(time = 0): WorldState {
    return {
      tick: Math.round(time * RATE),
      time,
      pieces: [...this.pieces.values()],
      robots: [...this.robots.values()],
      contacts: this.contacts,
    };
  }

  private change(id: number, change: PieceChange): this {
    this.pieces.set(id, { ...this.piece(id), ...change });
    return this;
  }
}

class Placer {
  constructor(
    private readonly scene: Scene,
    private readonly id: number,
    private readonly kind: PieceKind,
  ) {}

  /** Standing on the container's floor. */
  inContainer(team: Team, index: number, shift = 0): Scene {
    const [x, , z] = CONTAINER_SPOTS.find((s) => s.team === team && s.index === index)!.position;
    return this.scene
      .put(this.id, this.kind, [x + shift, CONTAINER.floor + this.middle, z])
      .touch(`piece:${this.id}`, `container:${team}:${index}:floor`);
  }

  /** Standing on another piece. */
  on(lower: number, shift = 0): Scene {
    const { position, kind } = this.scene.piece(lower);
    const height = position[1] + pieceHeight(kind) / 2 + this.middle;
    return this.scene
      .put(this.id, this.kind, [position[0] + shift, height, position[2]])
      .touch(`piece:${lower}`, `piece:${this.id}`);
  }

  /** Standing on the mat, in plan inches. */
  onMat(xIn: number, yIn: number): Scene {
    const [x, z] = toWorld(xIn, yIn);
    return this.scene.put(this.id, this.kind, [x, this.middle, z]).touch('mat', `piece:${this.id}`);
  }

  onBumper(xIn: number): Scene {
    return this.scene
      .put(this.id, this.kind, [toWorld(xIn, 0)[0], BUMPER.height + this.middle, BUMPER.centerZ])
      .touch(`piece:${this.id}`, 'bumper');
  }

  /** In the closed claw, touching nothing else. Plan inches. */
  inClaw(team: Team, xIn: number, yIn: number, height = 0.2): Scene {
    const [x, z] = toWorld(xIn, yIn);
    return this.scene.put(this.id, this.kind, [x, height, z]).grip(team, this.id);
  }

  /** On top of the robot's frame, touching nothing else. Plan inches. */
  onDeck(team: Team, xIn: number, yIn: number): Scene {
    const [x, z] = toWorld(xIn, yIn);
    return this.scene
      .put(this.id, this.kind, [x, 0.16 + this.middle, z])
      .touch(`robot:${team}:drivetrain`, `piece:${this.id}`);
  }

  private get middle(): number {
    return pieceHeight(this.kind) / 2;
  }
}

export const scene = (): Scene => new Scene();
