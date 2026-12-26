/** The physical world: field, pieces and robots, advanced one step at a time. */
import type { Vec2 } from '../shared/math';
import { BUMPER, type Team } from '../spec/field';
import { convexHull } from './geometry';
import { heldPieces } from './held';
import type { SimBody } from './jolt/body';
import { ContactWatcher, type SavedContacts } from './jolt/contacts';
import { Dents, type Dent } from './jolt/dents';
import { Engine, loadJolt, type JoltModule } from './jolt/engine';
import { addField } from './jolt/field';
import { addPiece, pieceOutline } from './jolt/pieces';
import { slowRolling } from './jolt/rolling';
import { EngineSnapshot } from './jolt/snapshot';
import { bendPaths, isTurning } from './jolt/turning';
import { findRescuePlace, RESCUE_SECONDS } from './rescue';
import { RobotUnit, type UnitState } from './robot-unit';
import { isOutside, wayBack } from './stray';
import { apply, compose, inverse } from '../shared/transform';
import type {
  BodyRef,
  ContactPair,
  RobotCommand,
  SavedWorld,
  SceneFrame,
  World,
  WorldSetup,
  WorldState,
} from './types';

export interface WorldOptions {
  /** Physics steps per second. */
  readonly rate?: 120 | 240;
  /** Where the browser finds the engine's file; Node finds it by itself. */
  readonly wasmUrl?: string;
}

/** Farther from the bumper than this, no part of a robot's drivetrain can be on it. */
const BUMPER_NEAR = 0.6;
const NUMBERS_PER_BODY = 7;
const NUMBERS_PER_DENT = 6;

export class PhysicsWorld implements World {
  /** How often a piece had to be put back into the field. */
  returned = 0;
  private tick = 0;
  private readonly dt: number;
  private readonly engine: Engine;
  private readonly pieces: readonly SimBody[];
  private readonly robots: readonly RobotUnit[];
  private readonly contacts: ContactWatcher;
  private readonly dents: Dents;
  private readonly snapshots = new Set<Snapshot>();

  static async create(setup: WorldSetup, options: WorldOptions = {}): Promise<PhysicsWorld> {
    return new PhysicsWorld(await loadJolt(options.wasmUrl), setup, options.rate ?? 120);
  }

  private constructor(
    jolt: JoltModule,
    readonly setup: WorldSetup,
    readonly rate: number,
  ) {
    this.dt = 1 / rate;
    this.engine = new Engine(jolt);
    addField(this.engine);
    this.pieces = setup.pieces.map((piece, id) => addPiece(this.engine, piece, id));
    this.robots = setup.robots.map(
      (start) => new RobotUnit(this.engine, start, rate, setup.breakdowns ?? false),
    );
    this.dents = new Dents(new Map(this.pieces.map((body, id) => [body, setup.pieces[id]!.kind])));
    this.contacts = new ContactWatcher(this.engine, this.dents);
    this.engine.system.OptimizeBroadPhase();
    this.prepare();
  }

  step(commands: Partial<Record<Team, RobotCommand>>): void {
    for (const robot of this.robots) this.advanceRescue(robot);
    this.returnStrays();
    for (const robot of this.robots) {
      robot.control(commands[robot.team] ?? null, this.dt);
      const { frame, bodies, treads } = robot.body;
      if (isTurning(frame)) {
        const along = [...bodies, ...treads.values(), ...this.heldBy(robot)];
        bendPaths(this.engine, frame, along, this.dt);
      }
    }
    slowRolling(this.engine, this.pieces, this.dt);
    this.contacts.begin(this.dt);
    for (const robot of this.robots) robot.beforeStep();
    this.engine.step(this.dt);
    this.contacts.end();
    for (const robot of this.robots) robot.afterStep(this.dt);
    for (const { body } of this.robots) body.centreTreads();
    this.tick += 1;
    for (const robot of this.robots) {
      if (Math.abs(robot.body.frame.position[2] - BUMPER.centerZ) < BUMPER_NEAR) robot.updateBank();
    }
  }

  observe(): WorldState {
    return {
      tick: this.tick,
      time: this.tick / this.rate,
      pieces: this.pieces.map((body, id) => ({
        id,
        kind: this.setup.pieces[id]!.kind,
        position: body.position,
        rotation: body.rotation,
        speed: Math.hypot(...body.velocity),
        spin: Math.hypot(...body.spin),
      })),
      robots: this.robots.map((robot) => robot.state()),
      contacts: this.namedContacts(),
    };
  }

  frame(into?: SceneFrame): SceneFrame {
    const frame = into ?? {
      pieces: new Float32Array(this.pieces.length * NUMBERS_PER_BODY),
      robots: this.robots.map(
        ({ body }) => new Float32Array(body.bodies.length * NUMBERS_PER_BODY),
      ),
    };
    writePlaces(this.pieces, frame.pieces);
    this.robots.forEach(({ body }, i) => writePlaces(body.bodies, frame.robots[i]!));
    this.writeDents(frame);
    return frame;
  }

  rescue(team: Team): void {
    const robot = this.robots.find((candidate) => candidate.team === team);
    if (robot) robot.rescueSteps ??= RESCUE_SECONDS * this.rate;
  }

  switchOff(): void {
    for (const robot of this.robots) robot.switchOff();
  }

  save(): SavedWorld {
    const snapshot: Snapshot = {
      tick: this.tick,
      returned: this.returned,
      engine: new EngineSnapshot(this.engine),
      contacts: this.contacts.save(),
      dents: this.dents.save(),
      robots: this.robots.map((robot) => robot.save()),
      release: () => {
        if (this.snapshots.delete(snapshot)) snapshot.engine.release();
      },
    };
    this.snapshots.add(snapshot);
    return snapshot;
  }

  restore(saved: SavedWorld): void {
    const snapshot = [...this.snapshots].find((candidate) => candidate === saved);
    if (!snapshot) throw new Error('This saved moment was released or belongs to another world');
    snapshot.engine.restore();
    this.tick = snapshot.tick;
    this.returned = snapshot.returned;
    this.contacts.load(snapshot.contacts);
    this.dents.load(snapshot.dents);
    this.robots.forEach((robot, i) => robot.load(snapshot.robots[i]!));
  }

  dispose(): void {
    for (const snapshot of [...this.snapshots]) snapshot.release();
    this.engine.dispose();
    this.contacts.dispose();
  }

  /** Everything touches and holds as in the middle of a match, and only now the clock starts. */
  private prepare(): void {
    const orders = this.setup.robots.map(({ team, before = [] }) => ({
      team,
      steps: before.flatMap(({ command, seconds }) =>
        Array.from({ length: Math.round(seconds * this.rate) }, () => command),
      ),
    }));
    const steps = Math.max(0, ...orders.map((order) => order.steps.length));
    for (let i = 0; i < steps; i++) {
      this.step(Object.fromEntries(orders.map((order) => [order.team, order.steps[i]])));
    }
    this.tick = 0;
  }

  private writeDents(frame: SceneFrame): void {
    if (!this.pieces.some((piece) => this.dents.has(piece))) {
      delete frame.dents;
      return;
    }
    frame.dents ??= new Float32Array(this.pieces.length * NUMBERS_PER_DENT);
    this.pieces.forEach((piece, i) => {
      const { at, now } = this.dents.of(piece);
      frame.dents!.set([...at, ...now], i * NUMBERS_PER_DENT);
    });
  }

  private advanceRescue(robot: RobotUnit): void {
    if (robot.rescueSteps === null) return;
    robot.rescueSteps -= 1;
    if (robot.rescueSteps > 0) return;
    robot.rescueSteps = null;
    const held = this.heldBy(robot);
    const now = robot.body.transform;
    const toRobot = inverse(now);
    const heldPoints = this.pieces.flatMap((piece, id) =>
      held.has(piece)
        ? this.outlinePoints(id).map((point) => apply(compose(toRobot, piece.transform), point))
        : [],
    );
    const place = findRescuePlace({
      team: robot.team,
      bank: robot.bank,
      now,
      points: [...robot.localPoints(), ...heldPoints],
      pieces: this.pieceOutlines((piece) => !held.has(piece)),
      robots: this.robots.filter((other) => other !== robot).map((other) => other.outline()),
    });
    robot.body.carry(place, [...held]);
    robot.repair();
  }

  private heldBy(robot: RobotUnit): Set<SimBody> {
    return heldPieces(this.contacts.pairs(), new Set(robot.body.bodies), robot.fingers);
  }

  private returnStrays(): void {
    this.pieces.forEach((piece, id) => {
      if (!isOutside(piece.position) || this.isTouchedByRobot(piece)) return;
      this.returned += 1;
      const obstacles = [
        ...this.pieceOutlines((other) => other !== piece),
        ...this.robots.map((robot) => robot.outline()),
      ];
      const { kind } = this.setup.pieces[id]!;
      const points = this.outlinePoints(id);
      this.engine.place(piece, wayBack({ kind, now: piece.transform, points }, obstacles));
    });
  }

  /** A claw may hold a piece out over the wall; that one is not lost yet. */
  private isTouchedByRobot(piece: SimBody): boolean {
    return this.contacts
      .pairs()
      .some(
        ([a, b]) =>
          (a === piece && b.ref.startsWith('robot')) || (b === piece && a.ref.startsWith('robot')),
      );
  }

  private outlinePoints(id: number) {
    return pieceOutline(this.setup.pieces[id]!.kind);
  }

  private pieceOutlines(which: (piece: SimBody) => boolean): Vec2[][] {
    return this.pieces.flatMap((piece, id) => {
      if (!which(piece)) return [];
      const { transform } = piece;
      const points = this.outlinePoints(id).map((point): Vec2 => {
        const [x, , z] = apply(transform, point);
        return [x, z];
      });
      return [convexHull(points)];
    });
  }

  private namedContacts(): ContactPair[] {
    const seen = new Set<string>();
    const contacts: ContactPair[] = [];
    for (const [{ ref: a }, { ref: b }] of this.contacts.pairs()) {
      const name = pairName(a, b);
      if (seen.has(name)) continue;
      seen.add(name);
      contacts.push({ a, b });
    }
    return contacts;
  }
}

interface Snapshot extends SavedWorld {
  readonly returned: number;
  readonly engine: EngineSnapshot;
  readonly contacts: SavedContacts;
  readonly dents: ReadonlyMap<SimBody, Dent>;
  readonly robots: readonly UnitState[];
}

const pairName = (a: BodyRef, b: BodyRef): string => (a < b ? `${a} ${b}` : `${b} ${a}`);

function writePlaces(bodies: readonly SimBody[], out: Float32Array): void {
  bodies.forEach((body, i) => {
    out.set(body.position, i * NUMBERS_PER_BODY);
    out.set(body.rotation, i * NUMBERS_PER_BODY + 3);
  });
}
