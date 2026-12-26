/**
 * Listens to every contact of a step: sets its friction from the two materials, corrects the mass
 * ratio between foam and robot, and remembers which bodies really touch. Before the step it asks
 * for more exact solving where a robot holds foam.
 */
import type Jolt from 'jolt-physics/wasm';
import { add, dot, scale, sub, type Vec3 } from '../../shared/math';
import { cross } from '../../shared/transform';
import { frictionBetween, type Friction, type Material } from '../../spec/materials';
import { readVector, type SimBody } from './body';
import type { Dents } from './dents';
import { LAYER, type Engine, type Layer } from './engine';
import { PushReader } from './pushes';

/** The engine also reports bodies that are only near each other; those further apart do not touch. */
const TOUCHING_GAP = 0.0002;
/** Surfaces that slide faster than this use the sliding friction, all others the static one. */
const SLIDING_SPEED = 0.02;
/** Bodies that turn slower than this (rad/s) need no correction for it. */
const HARDLY_TURNS = 0.05;
/** Contacts steeper than this count as pressing down. */
const PRESSING_DOWN = 0.7;
/** The part of its pressed mass with which a loose piece counts where it is pushed level. */
const SIDEWAYS = 0.05;
/** What a piece between a robot and a wall counts as, kg. */
const PINNED_MASS = 2;
/** An overlap of less than this never reaches the middle of a piece. A block is 25 mm thick. */
const REACHES_MIDDLE = 0.01;
/**
 * Nothing fixed really pushes a robot harder than this, in N; a crash at full speed gives up to 1,200.
 * Every step starts from the pushes of the one before. Two walls that hold a part between them can
 * keep up pushes that nothing causes any more. They grew to 18,000 N on a tube between two
 * containers, and when it turned a little, they threw the robot out of the field.
 */
const HARDEST_PUSH = 1500;
const ROBOTS = [LAYER.blue, LAYER.red] as const;
/** Room for this many bodies in the number that stands for a pair. */
const PAIR_BASE = 1024;

export interface SavedContacts {
  readonly touching: ReadonlySet<number>;
  readonly near: ReadonlySet<number>;
  readonly pressed: ReadonlySet<number>;
  readonly steepest: ReadonlyMap<number, number>;
  readonly under: ReadonlyMap<number, number>;
  readonly hasFalsePush: boolean;
}

export class ContactWatcher {
  /** Pairs that touched at the start of the last step; read them with `pairs`. */
  private touching = new Set<number>();
  /** These and all others that came within a few millimetres. */
  private near = new Set<number>();
  /** Pieces that an arm or a claw pressed down in this step and in the one before, by their index. */
  private pressed = new Set<number>();
  private pressedBefore: ReadonlySet<number> = new Set();
  /**
   * How steeply robots push each piece in this step, by its index: 0 level, 1 from above or below. The
   * steepest push counts, and for the step after also that on every other piece it touches.
   */
  private steepest = new Map<number, number>();
  private steepestBefore: ReadonlyMap<number, number> = new Map();
  /** Pieces under a robot, by their index, each with the lightness that it had there. */
  private under = new Map<number, number>();
  private underBefore: ReadonlyMap<number, number> = new Map();
  /**
   * Pieces that something fixed holds from the side in this step, such as a wall. The engine looks at
   * fixed things first, so this is complete when it comes to the robots.
   */
  private readonly pinned = new Set<number>();
  /**
   * Pieces that lay on something fixed in the last step, and those at the arm or claw of each robot.
   * A clamped piece trembles and lets go for single steps, so for those being near is enough.
   */
  private onFloor: ReadonlySet<SimBody> = new Set();
  private inClaw: ReadonlyMap<Layer, ReadonlySet<SimBody>> = new Map();
  /** Hands and arms at something hard, such as a wall or the other robot. */
  private stopped = new Set<SimBody>();
  private dt = 0;
  /** Whether a robot touches foam in this step, other than with an arm or a claw. */
  private hasLoad = false;
  /** Whether a robot touches something fixed in this step, other than the mat. */
  private hasStop = false;
  /** Whether the last step ended with a push that cannot be real. */
  private hasFalsePush = false;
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
    for (const body of before) if (!now.has(body)) this.engine.solveExactly(body, false);
    for (const body of now) this.engine.solveExactly(body, true);
    for (const piece of inClaw) this.engine.refreshContacts(piece);
    for (const [a, b] of this.bodiesOf(this.near)) {
      const piece = loadedPiece(a, b);
      if (piece && this.dents.has(piece)) this.engine.refreshContacts(piece);
    }
    for (const i of this.underBefore.keys()) this.engine.pullDown(this.engine.bodies[i]!, 1);
    this.underBefore = this.under;
    // A piece that counts as heavier than it is must not press on the floor with that weight.
    for (const [i, share] of this.under) this.engine.pullDown(this.engine.bodies[i]!, share);
    this.hasLoad = false;
    this.hasStop = false;
    this.engine.rememberPushes(!this.hasFalsePush);
    this.pressedBefore = this.pressed;
    this.steepestBefore = this.shared(this.steepest);
    this.pinned.clear();
    this.load({
      touching: new Set(),
      near: new Set(),
      pressed: new Set(),
      steepest: new Map(),
      under: new Map(),
      hasFalsePush: false,
    });
  }

  /** Lets the foam give way to what pressed on it, and looks for false pushes; call it after the step. */
  end(): void {
    const isLoad = (a: SimBody, b: SimBody): boolean => loadedPiece(a, b) !== undefined;
    this.dents.yield(this.hasLoad ? this.reader.read(isLoad, this.dt) : [], this.dt);
    this.hasFalsePush =
      this.hasStop &&
      this.reader.read(isStop, this.dt).some(({ impulse }) => impulse > HARDEST_PUSH * this.dt);
  }

  private clawPieces(): ReadonlySet<SimBody> {
    return new Set([...this.inClaw.values()].flatMap((pieces) => [...pieces]));
  }

  save(): SavedContacts {
    return {
      touching: new Set(this.touching),
      near: new Set(this.near),
      pressed: new Set(this.pressed),
      steepest: new Map(this.steepest),
      under: new Map(this.under),
      hasFalsePush: this.hasFalsePush,
    };
  }

  load({ touching, near, pressed, steepest, under, hasFalsePush }: SavedContacts): void {
    this.touching = new Set(touching);
    this.near = new Set(near);
    this.pressed = new Set(pressed);
    this.steepest = new Map(steepest);
    this.under = new Map(under);
    this.hasFalsePush = hasFalsePush;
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

  /** Gives all pieces that touch each other the largest of their numbers. */
  private shared(numbers: ReadonlyMap<number, number>): ReadonlyMap<number, number> {
    const all = new Map(numbers);
    const pairs = this.bodiesOf(this.touching).filter(([a, b]) => isPiece(a) && isPiece(b));
    let isDone = numbers.size === 0;
    while (!isDone) {
      isDone = true;
      for (const pair of pairs) {
        const most = Math.max(...pair.map(({ index }) => all.get(index) ?? 0));
        for (const { index } of pair) {
          if ((all.get(index) ?? 0) >= most) continue;
          all.set(index, most);
          isDone = false;
        }
      }
    }
    return all;
  }

  private handle(
    a: SimBody,
    b: SimBody,
    manifold: Jolt.ContactManifold,
    settings: Jolt.ContactSettings,
  ): void {
    const pair = Math.min(a.index, b.index) * PAIR_BASE + Math.max(a.index, b.index);
    if (
      passesThrough(a, manifold.mSubShapeID1, b) ||
      passesThrough(b, manifold.mSubShapeID2, a) ||
      isInsideOut(a, b, manifold)
    ) {
      settings.mIsSensor = true;
      return;
    }
    this.near.add(pair);
    this.hasStop ||= isStop(a, b);
    // The first step of a crash is the hardest one, so do not wait for the next.
    const stopped = stoppedPart(a, b);
    if (stopped && !this.stopped.has(stopped)) {
      this.engine.solveExactly(stopped, true);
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
    // The normal points from a to b.
    const upwards = manifold.mWorldSpaceNormal.GetY();
    if (isPiece(a) && holdsFromSide(b, upwards)) this.pinned.add(a.index);
    if (isPiece(b) && holdsFromSide(a, upwards)) this.pinned.add(b.index);
    const [one, other] = [this.lightness(a, b, upwards), this.lightness(b, a, -upwards)];
    settings.mInvMassScale1 = settings.mInvInertiaScale1 = one;
    settings.mInvMassScale2 = settings.mInvInertiaScale2 = other;
    if (isTouching && one < 1) this.remember(a, upwards, one);
    if (isTouching && other < 1) this.remember(b, -upwards, other);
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
   * Factor on the inverse mass of `body` where it meets `other`: below 1 it counts as heavier than it
   * is. `above` is 1 when the other one lies on top of it, -1 when it is under it.
   *
   * Foam under a robot needs that, or the robot would sink through it. But a piece with a changed mass
   * takes in less of a push than the robot gets back. Against the floor that does not matter. A piece
   * between two parts of a robot would drive that robot across the field, so there it keeps its mass.
   * If a claw presses a piece down and also closes around it, the piece counts the same for the whole
   * claw. With 0.25 kg above and 2 g at the sides, the arm once jumped up at 4 m/s. Rollers have to
   * pull the piece up, and so heavy a piece would not move.
   *
   * Nothing sinks into the floor from a level push, so there a piece counts less and brakes the robot
   * less. But the steepest push decides for the whole piece and for those that touch it. When a cone
   * stuck between the bars of a frame counted more below than at its side, the robot raced off with it
   * at 3 m/s.
   *
   * A wall behind a piece has to stop the whole robot, within a step. With less mass the robot would
   * push the tip of a cone through the wall, or its base down into the mat.
   */
  private lightness(body: SimBody, other: SimBody, above: number): number {
    if (!isPiece(body) || other.pressedMass === undefined) return 1;
    const isUnder = above > PRESSING_DOWN;
    const holds = isMechanism(other) && !other.rolls;
    if (isUnder && holds) this.pressed.add(body.index);
    const isHeldDown = !other.rolls && this.pressedBefore.has(body.index);
    const isPressed = (isUnder || isHeldDown) && this.onFloor.has(body);
    const isLoose = !isMechanism(other) && !this.inClaw.get(other.layer)?.has(body);
    if (!isPressed && !isLoose) return 1;
    if (isLoose && this.pinned.has(body.index)) return body.mass / PINNED_MASS;
    if (isPressed) return body.mass / other.pressedMass;
    const steep = this.steepestBefore.get(body.index) ?? Math.abs(above);
    const share = SIDEWAYS + (1 - SIDEWAYS) * steep;
    return body.mass / (other.pressedMass * share);
  }

  /** Keeps for the next step how a robot touches a piece that counts as heavier than it is. */
  private remember({ index }: SimBody, above: number, lightness: number): void {
    this.steepest.set(index, Math.max(Math.abs(above), this.steepest.get(index) ?? 0));
    if (above > PRESSING_DOWN) this.under.set(index, lightness);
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
 */
function isInsideOut(a: SimBody, b: SimBody, manifold: Jolt.ContactManifold): boolean {
  // From a to b.
  const normal = readVector(manifold.mWorldSpaceNormal);
  if ((isMat(a) && normal[1] < 0) || (isMat(b) && normal[1] > 0)) return true;
  if (manifold.mPenetrationDepth > REACHES_MIDDLE) return false;
  if (manifold.mRelativeContactPointsOn1.size() === 0) return false;
  const height = (piece: SimBody, surface: Vec3): number =>
    dot(sub(piece.centerOfMass, surface), normal);
  return (
    (isPiece(b) && height(b, readVector(manifold.GetWorldSpaceContactPointOn1(0))) < 0) ||
    (isPiece(a) && height(a, readVector(manifold.GetWorldSpaceContactPointOn2(0))) > 0)
  );
}

const isPiece = ({ layer }: SimBody): boolean => layer === LAYER.piece;
const isMat = ({ ref }: SimBody): boolean => ref === 'mat';
/** The tip of a cone is so thin that the engine may take the side of a wall for its top. */
const holdsFromSide = ({ layer }: SimBody, upwards: number): boolean =>
  layer === LAYER.fixed || (layer === LAYER.ground && Math.abs(upwards) < PRESSING_DOWN);
const isMechanism = ({ ref }: SimBody): boolean => ref.endsWith('mechanism');

/** Whether a robot meets something that cannot move, other than the mat. */
const isStop = (a: SimBody, b: SimBody): boolean =>
  (blocks(a) && b.pressedMass !== undefined) || (blocks(b) && a.pressedMass !== undefined);
const blocks = (body: SimBody): boolean => !body.moves && !isMat(body);

/** The part of a hand or an arm, where one meets anything but foam or the mat. */
function stoppedPart(a: SimBody, b: SimBody): SimBody | undefined {
  if (isMechanism(a) && !isPiece(b) && !isMat(b)) return a;
  if (isMechanism(b) && !isPiece(a) && !isMat(a)) return b;
  return undefined;
}

/** The piece, where a robot meets one with its frame or a wheel. Claws press with little force. */
function loadedPiece(a: SimBody, b: SimBody): SimBody | undefined {
  if (isPiece(a) && b.pressedMass !== undefined && !isMechanism(b)) return a;
  if (isPiece(b) && a.pressedMass !== undefined && !isMechanism(a)) return b;
  return undefined;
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
