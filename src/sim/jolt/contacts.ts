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
import { LAYER, type Engine } from './engine';

/** The engine also reports bodies that are only near each other; those further apart do not touch. */
const TOUCHING_GAP = 0.0002;
/** Surfaces that slide faster than this use the sliding friction, all others the static one. */
const SLIDING_SPEED = 0.02;
/** Bodies that turn slower than this (rad/s) need no correction for it. */
const HARDLY_TURNS = 0.05;
/** Contacts steeper than this count as pressing down. */
const PRESSING_DOWN = 0.7;
/** So do slanted ones, once the piece is pushed into the floor by more than this. */
const SLANTED = 0.2;
const PUSHED_IN = 0.002;
/** An overlap of less than this never reaches the middle of a piece. A block is 25 mm thick. */
const REACHES_MIDDLE = 0.01;
/** Room for this many bodies in the number that stands for a pair. */
const PAIR_BASE = 1024;

export interface SavedContacts {
  readonly touching: ReadonlySet<number>;
  readonly near: ReadonlySet<number>;
  readonly pushedIn: ReadonlySet<SimBody>;
}

export class ContactWatcher {
  /** Pairs that touched at the start of the last step; read them with `pairs`. */
  private touching = new Set<number>();
  /** These and all others that came within a few millimetres. */
  private near = new Set<number>();
  /** Pieces that something presses into a fixed body. */
  private pushedIn = new Set<SimBody>();
  private wasPushedIn: ReadonlySet<SimBody> = new Set();
  /**
   * Pieces that lay on something fixed in the last step, and those between parts of a robot. A
   * clamped piece trembles and lets go for single steps, so for those being near is enough.
   */
  private onFloor: ReadonlySet<SimBody> = new Set();
  private inClaw: ReadonlySet<SimBody> = new Set();
  private readonly listener: Jolt.ContactListenerJS;
  private readonly byPointer = new Map<number, SimBody>();
  private readonly frictions = new Map<string, Friction>();

  constructor(private readonly engine: Engine) {
    const { jolt, system } = engine;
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

  /** Forgets the last step's contacts; call it right before the next step. */
  begin(): void {
    this.onFloor = this.piecesOn(({ moves }) => !moves, this.touching);
    const before = this.inClaw;
    this.inClaw = this.piecesOn(({ ref }) => ref.endsWith('mechanism'), this.near);
    for (const piece of before) {
      if (!this.inClaw.has(piece)) this.engine.solveExactly(piece, false);
    }
    for (const piece of this.inClaw) {
      this.engine.solveExactly(piece, true);
      this.engine.refreshContacts(piece);
    }
    this.wasPushedIn = this.pushedIn;
    this.load({ touching: new Set(), near: new Set(), pushedIn: new Set() });
  }

  save(): SavedContacts {
    const { touching, near, pushedIn } = this;
    return { touching: new Set(touching), near: new Set(near), pushedIn: new Set(pushedIn) };
  }

  load({ touching, near, pushedIn }: SavedContacts): void {
    this.touching = new Set(touching);
    this.near = new Set(near);
    this.pushedIn = new Set(pushedIn);
    for (const body of this.engine.bodies) body.isTouched = false;
    for (const pair of this.pairs()) for (const body of pair) body.isTouched = true;
  }

  /** The touching bodies, each pair once. */
  pairs(): (readonly [SimBody, SimBody])[] {
    return this.bodiesOf(this.touching);
  }

  private bodiesOf(pairs: ReadonlySet<number>): (readonly [SimBody, SimBody])[] {
    const { bodies } = this.engine;
    return Array.from(pairs, (pair) => [
      bodies[Math.floor(pair / PAIR_BASE)]!,
      bodies[pair % PAIR_BASE]!,
    ]);
  }

  dispose(): void {
    this.engine.jolt.destroy(this.listener);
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
    if (isInsideOut(a, b, manifold)) {
      settings.mIsSensor = true;
      return;
    }
    this.near.add(pair);
    if (touches(manifold)) {
      this.touching.add(pair);
      a.isTouched = true;
      b.isTouched = true;
    }
    if (manifold.mPenetrationDepth > PUSHED_IN) {
      if (!a.moves) this.pushedIn.add(b);
      if (!b.moves) this.pushedIn.add(a);
    }
    const friction = this.friction(
      materialAt(a, manifold.mSubShapeID1, manifold),
      materialAt(b, manifold.mSubShapeID2, manifold),
    );
    settings.mCombinedFriction = slides(a, b, manifold) ? friction.sliding : friction.static;
    if (isPiece(a) || isPiece(b)) this.turnTogether(a, b, manifold, settings);
    // The normal points from a to b.
    const upwards = manifold.mWorldSpaceNormal.GetY();
    settings.mInvMassScale1 = settings.mInvInertiaScale1 = this.lightness(a, b, upwards);
    settings.mInvMassScale2 = settings.mInvInertiaScale2 = this.lightness(b, a, -upwards);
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
   * Only foam between a robot and the floor needs that. A piece with a changed mass takes in less of a
   * push than the robot gets back. Downwards the floor takes the rest, but sideways loose foam would
   * hold the robot back, and a piece between two of its parts would drive it across the field.
   */
  private lightness(body: SimBody, other: SimBody, above: number): number {
    if (!isPiece(body) || other.pressedMass === undefined || !this.onFloor.has(body)) return 1;
    const least = this.wasPushedIn.has(body) ? SLANTED : PRESSING_DOWN;
    return above > least ? body.mass / other.pressedMass : 1;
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
 */
function touches(manifold: Jolt.ContactManifold): boolean {
  if (manifold.mPenetrationDepth > -TOUCHING_GAP) return true;
  const normal = readVector(manifold.mWorldSpaceNormal);
  for (let i = manifold.mRelativeContactPointsOn1.size() - 1; i >= 0; i--) {
    const on1 = readVector(manifold.GetWorldSpaceContactPointOn1(i));
    const on2 = readVector(manifold.GetWorldSpaceContactPointOn2(i));
    if (dot(sub(on2, on1), normal) < TOUCHING_GAP) return true;
  }
  return false;
}

/**
 * About once in 100,000 contacts the engine takes the opposite direction and would push a cone out
 * through the far side of the mat. The middle of a piece always lies on the side of the surface to
 * which it is pushed, unless the two really overlap that far. Leaving a contact out for one step is
 * enough.
 */
function isInsideOut(a: SimBody, b: SimBody, manifold: Jolt.ContactManifold): boolean {
  if (manifold.mPenetrationDepth > REACHES_MIDDLE) return false;
  if (manifold.mRelativeContactPointsOn1.size() === 0) return false;
  // From a to b.
  const normal = readVector(manifold.mWorldSpaceNormal);
  const height = (piece: SimBody, surface: Vec3): number =>
    dot(sub(piece.centerOfMass, surface), normal);
  return (
    (isPiece(b) && height(b, readVector(manifold.GetWorldSpaceContactPointOn1(0))) < 0) ||
    (isPiece(a) && height(a, readVector(manifold.GetWorldSpaceContactPointOn2(0))) > 0)
  );
}

const isPiece = ({ layer }: SimBody): boolean => layer === LAYER.piece;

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
