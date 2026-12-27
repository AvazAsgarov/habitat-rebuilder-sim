/**
 * Listens to every contact of a step: sets its friction from the two materials, lets foam count as
 * heavy as masses.ts says, and remembers which bodies really touch. Before the step it asks for more
 * exact solving where a robot holds foam.
 */
import type Jolt from 'jolt-physics/wasm';
import { add, dot, scale, sub, type Vec3 } from '../../shared/math';
import { cross } from '../../shared/transform';
import type { Team } from '../../spec/field';
import { frictionBetween, type Friction, type Material } from '../../spec/materials';
import { readVector, type SimBody } from './body';
import type { Dents } from './dents';
import { EXACT, LAYER, VERY_EXACT, type Engine, type Layer } from './engine';
import { PieceMasses, type SavedMasses } from './masses';
import { PushReader } from './pushes';

/** The engine also reports bodies that are only near each other; those further apart do not touch. */
const TOUCHING_GAP = 0.0002;
/** Surfaces that slide faster than this use the sliding friction, all others the static one. */
const SLIDING_SPEED = 0.02;
/** Bodies that turn slower than this (rad/s) need no correction for it. */
const HARDLY_TURNS = 0.05;
/** Contacts steeper than this count as pressing down. */
const PRESSING_DOWN = 0.7;
/** An overlap of less than this never reaches the middle of a piece. A block is 25 mm thick. */
const REACHES_MIDDLE = 0.01;
/** No point of a contact between two robots lies this much deeper than the contact itself. */
const CONTRADICTS = 0.01;
const ROBOTS = [LAYER.blue, LAYER.red] as const;
/** Room for this many bodies in the number that stands for a pair. */
const PAIR_BASE = 1024;

export interface SavedContacts {
  readonly touching: ReadonlySet<number>;
  readonly near: ReadonlySet<number>;
  readonly pressed: ReadonlySet<number>;
  readonly wrongSide: ReadonlySet<number>;
  readonly masses: SavedMasses;
}

export class ContactWatcher {
  /** Pairs that touched at the start of the last step; read them with `pairs`. */
  private touching = new Set<number>();
  /** These and all others that came within a few millimetres. */
  private near = new Set<number>();
  /** Pieces that an arm or a claw pressed down in this step and in the one before, by their index. */
  private pressed = new Set<number>();
  private pressedBefore: ReadonlySet<number> = new Set();
  /** Pairs of robot parts whose contact was left out because the engine took the wrong side. */
  private wrongSide = new Set<number>();
  /**
   * Pieces that lay on something fixed in the last step, and those at the arm or claw of each robot.
   * A clamped piece trembles and lets go for single steps, so for those being near is enough.
   */
  private onFloor: ReadonlySet<SimBody> = new Set();
  private inClaw: ReadonlyMap<Layer, ReadonlySet<SimBody>> = new Map();
  /** Pieces that touched a robot in the last step. */
  private atRobot: ReadonlySet<SimBody> = new Set();
  /** Hands and arms at something hard, such as a wall or the other robot. */
  private stopped = new Set<SimBody>();
  private dt = 0;
  /** Whether a robot touches foam in this step, other than with an arm or a claw. */
  private hasLoad = false;
  /** By the index of the piece. */
  private readonly masses: PieceMasses;
  private readonly reader: PushReader;
  private readonly listener: Jolt.ContactListenerJS;
  private readonly byPointer = new Map<number, SimBody>();
  private readonly frictions = new Map<string, Friction>();

  constructor(
    private readonly engine: Engine,
    private readonly dents: Dents,
  ) {
    const { jolt, system } = engine;
    this.reader = new PushReader(engine);
    this.masses = new PieceMasses(engine.bodies.map(({ mass }) => mass));
    for (const body of engine.bodies) this.byPointer.set(jolt.getPointer(body.native), body);
    const listener = new jolt.ContactListenerJS();
    const handle = (a: number, b: number, manifold: number, settings: number): void =>
      this.handle(
        this.byPointer.get(a)!,
        this.byPointer.get(b)!,
        jolt.wrapPointer(manifold, jolt.ContactManifold),
        jolt.wrapPointer(settings, jolt.ContactSettings),
      );
    listener.OnContactValidate = () => jolt.ValidateResult_AcceptAllContactsForThisBodyPair;
    listener.OnContactAdded = handle;
    listener.OnContactPersisted = handle;
    listener.OnContactRemoved = () => {};
    system.SetContactListener(listener);
    this.listener = listener;
  }

  /** Forgets the last step's contacts; call it right before the next step of `dt` seconds. */
  begin(dt: number): void {
    this.dt = dt;
    this.onFloor = this.piecesOn(({ moves }) => !moves, this.touching);
    this.atRobot = new Set(
      this.bodiesOf(this.touching).flatMap(([a, b]) => pieceAtRobot(a, b) ?? []),
    );
    const before = new Set([...this.clawPieces(), ...this.stopped]);
    this.inClaw = new Map(
      ROBOTS.map((robot) => [
        robot,
        this.piecesOn((body) => body.layer === robot && isMechanism(body), this.near),
      ]),
    );
    const inClaw = this.clawPieces();
    const atSolid = this.bodiesOf(this.near).flatMap(([a, b]) => stoppedPart(a, b) ?? []);
    this.stopped = new Set(atSolid);
    const now = new Set([...inClaw, ...this.stopped]);
    for (const body of before) if (!now.has(body)) this.engine.solveIn(body, 0);
    for (const body of now) this.engine.solveIn(body, this.stopped.has(body) ? VERY_EXACT : EXACT);
    for (const piece of inClaw) this.engine.refreshContacts(piece);
    for (const [a, b] of this.bodiesOf(this.near)) {
      const piece = loadedPiece(a, b);
      if (piece && this.dents.has(piece)) this.engine.refreshContacts(piece);
    }
    // The engine would keep the wrong contact, and a kept one no longer contradicts itself.
    for (const [body] of this.bodiesOf(this.wrongSide)) this.engine.refreshContacts(body);
    this.wrongSide = new Set();
    this.weighPieces();
    this.hasLoad = false;
    this.pressedBefore = this.pressed;
    this.pressed = new Set();
    this.touch(new Set(), new Set());
  }

  /** Gives the pieces at a robot the mass that they count as, and all others their own one back. */
  private weighPieces(): void {
    const pairs = this.bodiesOf(this.touching).filter(([a, b]) => isPiece(a) && isPiece(b));
    for (const [i, mass] of this.masses.begin(pairs.map(([a, b]) => [a.index, b.index]))) {
      const piece = this.engine.bodies[i]!;
      // On the floor it presses with its own weight only, or its friction would brake the robot.
      this.engine.countAs(piece, mass, this.onFloor.has(piece) ? piece.mass / mass : 1);
    }
  }

  /** Lets the foam give way to what pressed on it; call it after the step. */
  end(): void {
    this.masses.end();
    const isLoad = (a: SimBody, b: SimBody): boolean => loadedPiece(a, b) !== undefined;
    this.dents.yield(this.hasLoad ? this.reader.read(isLoad, this.dt) : [], this.dt);
  }

  private clawPieces(): ReadonlySet<SimBody> {
    return new Set([...this.inClaw.values()].flatMap((pieces) => [...pieces]));
  }

  save(): SavedContacts {
    return {
      touching: new Set(this.touching),
      near: new Set(this.near),
      pressed: new Set(this.pressed),
      wrongSide: new Set(this.wrongSide),
      masses: this.masses.save(),
    };
  }

  load({ touching, near, pressed, wrongSide, masses }: SavedContacts): void {
    // The engine does not save the mass of a body.
    for (const i of this.masses.load(masses)) {
      const piece = this.engine.bodies[i]!;
      this.engine.countAs(piece, piece.mass, 1);
    }
    this.pressed = new Set(pressed);
    this.wrongSide = new Set(wrongSide);
    this.touch(touching, near);
  }

  private touch(touching: ReadonlySet<number>, near: ReadonlySet<number>): void {
    this.touching = new Set(touching);
    this.near = new Set(near);
    for (const body of this.engine.bodies) body.isTouched = false;
    for (const pair of this.pairs()) for (const body of pair) body.isTouched = true;
  }

  /**
   * The touching bodies, each pair once. The engine reports them in another order after a restore, so
   * they are sorted.
   */
  pairs(): (readonly [SimBody, SimBody])[] {
    return this.bodiesOf([...this.touching].sort((one, other) => one - other));
  }

  private bodiesOf(pairs: Iterable<number>): (readonly [SimBody, SimBody])[] {
    const { bodies } = this.engine;
    return Array.from(pairs, (pair) => [
      bodies[Math.floor(pair / PAIR_BASE)]!,
      bodies[pair % PAIR_BASE]!,
    ]);
  }

  dispose(): void {
    this.engine.jolt.destroy(this.listener);
    this.reader.dispose();
  }

  /** The pieces that touch one of these bodies, directly or with other pieces in between. */
  private piecesOn(
    isStart: (body: SimBody) => boolean,
    contacts: ReadonlySet<number>,
  ): ReadonlySet<SimBody> {
    const found = new Set<SimBody>();
    const counts = (body: SimBody): boolean => found.has(body) || isStart(body);
    const pairs = this.bodiesOf(contacts).flatMap(([a, b]) => [[a, b] as const, [b, a] as const]);
    let before = -1;
    while (found.size > before) {
      before = found.size;
      for (const [a, b] of pairs) if (isPiece(a) && counts(b)) found.add(a);
    }
    return found;
  }

  private handle(
    a: SimBody,
    b: SimBody,
    manifold: Jolt.ContactManifold,
    settings: Jolt.ContactSettings,
  ): void {
    const pair = Math.min(a.index, b.index) * PAIR_BASE + Math.max(a.index, b.index);
    const isWrong = isInsideOut(a, b, manifold);
    // It is left out for this step only, so a piece goes on counting as it did.
    if (isWrong) for (const { index } of [a, b]) this.masses.keep(index);
    if (isWrong && isRobot(a) && isRobot(b)) this.wrongSide.add(pair);
    if (
      isWrong ||
      passesThrough(a, manifold.mSubShapeID1, b) ||
      passesThrough(b, manifold.mSubShapeID2, a)
    ) {
      settings.mIsSensor = true;
      return;
    }
    this.near.add(pair);
    // The first step of a crash is the hardest one, so do not wait for the next.
    const stopped = stoppedPart(a, b);
    if (stopped && !this.stopped.has(stopped)) {
      this.engine.solveIn(stopped, VERY_EXACT);
      this.stopped.add(stopped);
    }
    const isTouching = touches(a, b, manifold, this.dt);
    if (isTouching) {
      this.touching.add(pair);
      a.isTouched = true;
      b.isTouched = true;
    }
    this.giveWay(a, b, manifold);
    const friction = this.friction(
      materialAt(a, manifold.mSubShapeID1, manifold),
      materialAt(b, manifold.mSubShapeID2, manifold),
    );
    settings.mCombinedFriction = slides(a, b, manifold) ? friction.sliding : friction.static;
    if (isPiece(a) || isPiece(b)) this.turnTogether(a, b, manifold, settings);
    // From a to b.
    const normal = readVector(manifold.mWorldSpaceNormal);
    const back = scale(normal, -1);
    this.lean(a, b, normal);
    this.lean(b, a, back);
    const [one, other] = [
      this.lightness(a, b, back, isTouching),
      this.lightness(b, a, normal, isTouching),
    ];
    settings.mInvMassScale1 = settings.mInvInertiaScale1 = one;
    settings.mInvMassScale2 = settings.mInvInertiaScale2 = other;
  }

  /** Notes what holds a piece. `way` points from the piece to the other body. */
  private lean(body: SimBody, other: SimBody, way: Vec3): void {
    if (!isPiece(body)) return;
    const { index: piece } = body;
    if (isPiece(other)) this.masses.lean({ piece, on: other.index, way });
    if (other.pressedMass !== undefined && !isMechanism(other))
      this.masses.lean({ piece, on: teamOf(other), way });
    if (!other.moves)
      this.masses.lean({ piece, on: holdsFromSide(other, way[1]) ? 'fixed' : 'floor', way });
  }

  /** Moves the surface of a dented piece back to the bottom of its dent. */
  private giveWay(a: SimBody, b: SimBody, manifold: Jolt.ContactManifold): void {
    const piece = loadedPiece(a, b);
    if (!piece) return;
    this.hasLoad = true;
    const isFirst = piece === a;
    // The normal points from a to b.
    const into = scale(readVector(manifold.mWorldSpaceNormal), isFirst ? -1 : 1);
    const depth = this.dents.depth(piece, into);
    if (depth === 0) return;
    const shift = scale(into, depth);
    const points = isFirst
      ? manifold.mRelativeContactPointsOn1
      : manifold.mRelativeContactPointsOn2;
    for (let i = points.size() - 1; i >= 0; i--) {
      const point = points.at(i);
      const [x, y, z] = add(readVector(point), shift);
      point.Set(x, y, z);
    }
  }

  /**
   * For friction the engine compares the speeds of two points, one on each body, that lie up to a few
   * millimetres apart. When both bodies turn together, these speeds differ although nothing slides,
   * and a cone in a turning claw would spin by itself. This tells the engine about the difference.
   */
  private turnTogether(
    a: SimBody,
    b: SimBody,
    manifold: Jolt.ContactManifold,
    settings: Jolt.ContactSettings,
  ): void {
    const spin = scale(add(a.spin, b.spin), 0.5);
    if (Math.hypot(...spin) < HARDLY_TURNS) return;
    const count = manifold.mRelativeContactPointsOn1.size();
    let gap: Vec3 = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const on1 = readVector(manifold.GetWorldSpaceContactPointOn1(i));
      const on2 = readVector(manifold.GetWorldSpaceContactPointOn2(i));
      gap = add(gap, sub(on1, on2));
    }
    settings.mRelativeLinearSurfaceVelocity = this.engine.vector(
      cross(spin, scale(gap, 1 / count)),
    );
  }

  /**
   * Notes what a piece has to count as at this robot, for the next step. Until then its real mass is
   * too small for a part that lands on it, so in this one contact it counts more. Returns the factor
   * on its inverse mass there. `push` points from the robot to the piece.
   *
   * A piece that touched the robot already has to wait for the next step. Its other contacts count it
   * as before, and with two masses in one step the solver loses its way: a block between claw, frame,
   * bumper and mat threw a robot away at hundreds of metres per second. In the first step of a touch
   * that can still happen. Then only the net in robot.ts helps.
   */
  private lightness(body: SimBody, other: SimBody, push: Vec3, isTouching: boolean): number {
    if (!isPiece(body) || other.pressedMass === undefined) return 1;
    const mass = this.massAt(body, other, other.pressedMass, push);
    if (mass > body.mass) this.masses.ask(body.index, mass);
    if (!isTouching || this.atRobot.has(body)) return 1;
    return Math.min(1, this.masses.of(body.index) / mass);
  }

  private massAt(body: SimBody, other: SimBody, pressedMass: number, way: Vec3): number {
    const isUnder = way[1] < -PRESSING_DOWN;
    const holds = isMechanism(other) && !other.rolls;
    if (isUnder && holds) this.pressed.add(body.index);
    const isHeldDown = !other.rolls && this.pressedBefore.has(body.index);
    const isPressed = (isUnder || isHeldDown) && this.onFloor.has(body);
    const isLoose = !isMechanism(other) && !this.inClaw.get(other.layer)?.has(body);
    const push = { robot: teamOf(other), way, pressedMass, isPressed, isLoose };
    return this.masses.at(body.index, push);
  }

  private friction(a: Material, b: Material): Friction {
    const key = `${a}|${b}`;
    let friction = this.frictions.get(key);
    if (!friction) this.frictions.set(key, (friction = frictionBetween(a, b)));
    return friction;
  }
}

/**
 * The engine's own depth may be measured to edges it rounds off, up to a millimetre inside the
 * real ones, so what looks like a gap is measured again between the points on both surfaces.
 *
 * Two bodies that close their gap within this step touch as well. The engine stops them in this
 * step, and after a short hit they may be apart again before the next one looks.
 */
function touches(a: SimBody, b: SimBody, manifold: Jolt.ContactManifold, dt: number): boolean {
  if (manifold.mPenetrationDepth > -TOUCHING_GAP) return true;
  const normal = readVector(manifold.mWorldSpaceNormal);
  for (let i = manifold.mRelativeContactPointsOn1.size() - 1; i >= 0; i--) {
    const on1 = readVector(manifold.GetWorldSpaceContactPointOn1(i));
    const on2 = readVector(manifold.GetWorldSpaceContactPointOn2(i));
    const closing = dot(sub(a.velocityAt(on1), b.velocityAt(on2)), normal);
    if (dot(sub(on2, on1), normal) < Math.max(TOUCHING_GAP, closing * dt)) return true;
  }
  return false;
}

const passesThrough = (body: SimBody, subShape: Jolt.SubShapeID, { layer }: SimBody): boolean =>
  body.passes(subShape.GetValue()).includes(layer);

/**
 * About once in 100,000 contacts the engine takes the opposite direction and would push a cone or a
 * claw out through the far side of the mat. The mat only has a top. And the middle of a piece always
 * lies on the side of the surface to which it is pushed, unless the two really overlap that far.
 * Leaving a contact out for one step is enough.
 *
 * Between two robots the engine contradicts itself when it does that: it says that the contact is 2 mm
 * deep, but its points lie on the far sides, 1 to 44 cm deep in the other robot. In 4 of 600 rough
 * matches that made a robot jump. No healthy contact has a point more than 6 mm deeper than itself.
 */
function isInsideOut(a: SimBody, b: SimBody, manifold: Jolt.ContactManifold): boolean {
  // From a to b.
  const normal = readVector(manifold.mWorldSpaceNormal);
  if ((isMat(a) && normal[1] < 0) || (isMat(b) && normal[1] > 0)) return true;
  if (isRobot(a) && isRobot(b))
    return deepestPoint(manifold, normal) > manifold.mPenetrationDepth + CONTRADICTS;
  if (manifold.mPenetrationDepth > REACHES_MIDDLE) return false;
  if (manifold.mRelativeContactPointsOn1.size() === 0) return false;
  const height = (piece: SimBody, surface: Vec3): number =>
    dot(sub(piece.centerOfMass, surface), normal);
  return (
    (isPiece(b) && height(b, readVector(manifold.GetWorldSpaceContactPointOn1(0))) < 0) ||
    (isPiece(a) && height(a, readVector(manifold.GetWorldSpaceContactPointOn2(0))) > 0)
  );
}

function deepestPoint(manifold: Jolt.ContactManifold, normal: Vec3): number {
  let deepest = -Infinity;
  for (let i = manifold.mRelativeContactPointsOn1.size() - 1; i >= 0; i--) {
    const on1 = readVector(manifold.GetWorldSpaceContactPointOn1(i));
    const on2 = readVector(manifold.GetWorldSpaceContactPointOn2(i));
    deepest = Math.max(deepest, dot(sub(on1, on2), normal));
  }
  return deepest;
}

const teamOf = ({ layer }: SimBody): Team => (layer === LAYER.blue ? 'blue' : 'red');
const isPiece = ({ layer }: SimBody): boolean => layer === LAYER.piece;
const isRobot = ({ layer }: SimBody): boolean => layer === LAYER.blue || layer === LAYER.red;
const isMat = ({ ref }: SimBody): boolean => ref === 'mat';
/** The tip of a cone is so thin that the engine may take the side of a wall for its top. */
const holdsFromSide = ({ layer }: SimBody, upwards: number): boolean =>
  layer === LAYER.fixed || (layer === LAYER.ground && Math.abs(upwards) < PRESSING_DOWN);
const isMechanism = ({ ref }: SimBody): boolean => ref.endsWith('mechanism');

/** The part of a hand or an arm, where one meets anything but foam or the mat. */
function stoppedPart(a: SimBody, b: SimBody): SimBody | undefined {
  if (isMechanism(a) && !isPiece(b) && !isMat(b)) return a;
  if (isMechanism(b) && !isPiece(a) && !isMat(a)) return b;
  return undefined;
}

/** The piece, where a robot meets one with any of its parts. */
function pieceAtRobot(a: SimBody, b: SimBody): SimBody | undefined {
  if (isPiece(a) && b.pressedMass !== undefined) return a;
  if (isPiece(b) && a.pressedMass !== undefined) return b;
  return undefined;
}

/** The same without the claws, which press with little force. */
function loadedPiece(a: SimBody, b: SimBody): SimBody | undefined {
  return isMechanism(a) || isMechanism(b) ? undefined : pieceAtRobot(a, b);
}

function materialAt(
  { surface }: SimBody,
  subShape: Jolt.SubShapeID,
  manifold: Jolt.ContactManifold,
): Material {
  if (typeof surface === 'string') return surface;
  return surface(subShape.GetValue(), manifold.GetWorldSpaceContactPointOn1(0).GetY());
}

function slides(a: SimBody, b: SimBody, manifold: Jolt.ContactManifold): boolean {
  if (a.fastest + b.fastest < SLIDING_SPEED) return false;
  const point = readVector(manifold.GetWorldSpaceContactPointOn1(0));
  const speed: Vec3 = sub(a.velocityAt(point), b.velocityAt(point));
  const across = dot(speed, readVector(manifold.mWorldSpaceNormal));
  return dot(speed, speed) - across * across > SLIDING_SPEED * SLIDING_SPEED;
}
